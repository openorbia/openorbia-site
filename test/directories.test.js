// /directories/ (lib/directories.js): the paid directory submission service, kept honest
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { DIRECTORIES, AWESOME_LISTS, PLANS, PAYMENT_LINKS, LAUNCH_PROMO, LAUNCH_DISCOUNT, money, SALE_ENDS, isPaymentLink, onLaunchPrice, planLink, planOnSale, anyOnSale, DIRECTORY_PATHS, directoriesResponse, renderDirectories } from '../lib/directories.js';
import { sitemapXml } from '../lib/seo.js';
import { canonicalRedirect } from '../lib/security-headers.js';

const STRIPE_HOST = new URL('https://buy.stripe.com/').hostname;
const BEFORE = Date.parse('2026-12-15T12:00:00Z'), AFTER = Date.parse('2027-01-02T12:00:00Z');

test('every directory is sourced on its own https page, free to submit, and listed once', () => {
  const names = new Set();
  for (const d of DIRECTORIES) {
    assert.ok(!names.has(d.name.toLowerCase()), `${d.name}: once`); names.add(d.name.toLowerCase());
    for (const k of ['url', 'submit', 'source']) assert.match(d[k], /^https:\/\//, `${d.name}: ${k}`);
    assert.ok(['launch', 'ai', 'startup', 'software', 'opensource', 'dev'].includes(d.category), `${d.name}: category`);
    assert.ok(['yes', 'wait'].includes(d.free), `${d.name}: only directories with a free way to submit`);
    assert.ok(['none', 'email', 'account'].includes(d.account), `${d.name}: account`);
    assert.match(d.checked, /^\d{4}-\d{2}-\d{2}$/, `${d.name}: checked`);
  }
});

test('two plans: launch prices until the end of Dec 31 (Central), regular prices after, switched by the date', () => {
  // changed 2026-11-29: the founder's Stripe coupon "Launch Sale" is 50% off (OPENORBIA50), so $29 -> $14.50 and $49 -> $24.50
  assert.deepEqual(PLANS.map(p => [p.id, p.sale, p.regular, p.size]), [['launch', 14.5, 29, 20], ['max', 24.5, 49, 20]]);
  assert.equal(SALE_ENDS, Date.parse('2027-01-01T06:00:00Z'), 'midnight Central');
  assert.ok(onLaunchPrice(BEFORE) && !onLaunchPrice(AFTER) && !onLaunchPrice(SALE_ENDS));
  // the page's own content, after the header (the header's sale bar is hidden by nav.js once the sale ends)
  const body = html => html.slice(html.indexOf('</header>'));
  const before = body(renderDirectories(BEFORE)), after = body(renderDirectories(AFTER));
  for (const p of PLANS) {
    assert.ok(before.includes(`${money(p.sale)}<span> launch price</span>`) && before.includes(`${money(p.regular)} from Jan 1, 2027 · 50% off until then`), `${p.id}: both prices shown before`);
    assert.ok(after.includes(`${money(p.regular)}<span> one time</span>`) && !after.includes('launch price') && !after.includes('50% off'), `${p.id}: regular after`);
  }
  assert.ok(!/was \$|<s>|<del>|line-through/.test(before), 'no crossed-out "was" price');
});

test('one link per plan at the regular price; the launch code is added until the sale ends, and never after', () => {
  for (const p of PLANS) {
    const link = PAYMENT_LINKS[p.id];
    assert.ok(link === '' || isPaymentLink(link), `${p.id}: an empty link or a buy.stripe.com link`);
    for (const now of [BEFORE, AFTER]) assert.equal(planOnSale(p, now), DIRECTORIES.length >= p.size && isPaymentLink(link), p.id);
    if (isPaymentLink(link)) {
      assert.equal(planLink(p, BEFORE), `${link}?prefilled_promo_code=${LAUNCH_PROMO}`);
      assert.equal(planLink(p, AFTER), link);
    } else assert.equal(planLink(p, BEFORE), '');
  }
  // one code, 50% off both plans, gives both launch prices
  assert.equal(LAUNCH_PROMO, 'OPENORBIA50');
  for (const p of PLANS) assert.equal(p.sale, p.regular * (1 - LAUNCH_DISCOUNT), p.id);
  assert.equal(money(14.5), '$14.50');
  assert.equal(money(29), '$29');
  assert.match(LAUNCH_PROMO, /^[A-Z0-9]+$/);
  assert.ok(!isPaymentLink('https://evil.example/buy.stripe.com/x') && !isPaymentLink('http://buy.stripe.com/x'));
});

test('the page: the rules, the public list, "Opening soon" until a plan is on sale, and noindex until then', async () => {
  const res = directoriesResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/directories/">'));
  assert.ok(html.includes('Paying never changes anything on OpenOrbia.'));
  assert.ok(html.includes('Launching on OpenOrbia is free'));
  assert.ok(html.includes("we can't promise any site will list you"));
  assert.ok(html.includes('we never post as you'));
  for (const d of DIRECTORIES) assert.ok(html.includes(`href="${d.url}"`), d.name);
  if (!anyOnSale()) {
    const hosts = [...html.matchAll(/href="(https:[^"]+)"/g)].map(m => new URL(m[1].replace(/&amp;/g, '&')).hostname);
    assert.ok(html.includes('Opening soon') && hosts.every(h => h !== STRIPE_HOST), 'no payment link while nothing is on sale');
    assert.ok(html.includes('<meta name="robots" content="noindex">'));
    assert.deepEqual(DIRECTORY_PATHS, []);
    assert.ok(!sitemapXml().includes('/directories/'));
  }
});

test('routing: function and middleware, slash redirect', () => {
  assert.ok(existsSync(new URL('../functions/directories/index.js', import.meta.url)) && existsSync(new URL('../functions/directories/_middleware.js', import.meta.url)));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/directories')).headers.get('location'), '/directories/');
});

test('awesome lists: GitHub repositories, sourced, free, kept apart from the directory count, and shown on the page', () => {
  const names = new Set(DIRECTORIES.map(d => d.name.toLowerCase()));
  for (const d of AWESOME_LISTS) {
    assert.match(d.url, /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/, d.name);
    for (const k of ['submit', 'source']) assert.match(d[k], /^https:\/\//, `${d.name}: ${k}`);
    assert.equal(d.free, 'yes', d.name);
    assert.ok(!names.has(d.name.toLowerCase()), `${d.name}: not also a directory`); names.add(d.name.toLowerCase());
  }
  const html = renderDirectories();
  for (const d of AWESOME_LISTS) assert.ok(html.includes(`href="${d.url}"`), d.name);
  for (const p of PLANS) assert.equal(planOnSale(p), DIRECTORIES.length >= p.size && isPaymentLink(PAYMENT_LINKS[p.id]), `${p.id}: awesome lists don't count toward the size`);
});

test('Max is the clear best value: more placements, growing, the guarantee, and the price gap shown under Launch', () => {
  const [launch, max] = PLANS;
  assert.ok(max.best && !launch.best);
  assert.equal(launch.placements(), 25);
  assert.equal(max.placements(), DIRECTORIES.length + AWESOME_LISTS.length);
  assert.ok(max.placements() > launch.placements());
  const before = renderDirectories(BEFORE), after = renderDirectories(AFTER);
  assert.ok(before.includes('Want everything? Max is $10 more.') && after.includes('Want everything? Max is $20 more.'));
  assert.ok(before.includes(`Up to ${max.placements()} placements, and growing`) && before.includes('Up to 25 placements<'));
  assert.ok(before.includes('Every directory we add in the next 3 months, submitted for you free'));
  assert.ok(before.includes('at least 10 live listings within 60 days'));
  // nothing on OpenOrbia itself is part of any plan (no paid placement)
  assert.ok(!/featured on OpenOrbia|newsletter|priority review|faster review|homepage/i.test(PLANS.flatMap(p => p.includes).join(' ')));
});

test('the promise cards and the catalog stats are true: no "manual" claim, no Domain Rating or dofollow numbers we do not have', () => {
  const html = renderDirectories(BEFORE);
  assert.ok(html.includes('No subscription. No recurring fees.') && html.includes('with a person watching. Never a bulk bot.'));
  assert.ok(!/100% manual|by hand|Domain Rating|dofollow links/i.test(html.slice(html.indexOf('dir-promises'), html.indexOf('</dl>'))));
  assert.ok(html.includes(`<dt>Directories</dt><dd>${DIRECTORIES.length}</dd>`) && html.includes(`<dt>GitHub awesome lists</dt><dd>${AWESOME_LISTS.length}</dd>`));
  assert.ok(DIRECTORIES.every(d => ['yes', 'wait'].includes(d.free)), 'so "100% free to submit" holds');
});

test('delivery times and the refund rule are on the page, matching what Stripe shows (7-14 days)', () => {
  const html = renderDirectories(BEFORE);
  assert.ok(html.includes('Launch is done within 7 days, Max within 14'));
  assert.ok(html.includes('A full refund if you ask before we start'), 'in the FAQ');
  assert.ok(html.includes('A report with every site and its status, within 7 days') && html.includes('A report within 14 days'));
});

test('the catalog table: every directory and list as a row, tabs and search for the script, and paging 25 at a time', async () => {
  const { view, PER_PAGE } = await import('../public/assets/directories.js');
  const html = renderDirectories(BEFORE);
  const rows = [...html.matchAll(/<tr data-cat="([a-z]+)" data-q="([^"]*)">/g)];
  assert.equal(rows.length, DIRECTORIES.length + AWESOME_LISTS.length, 'one row each');
  assert.ok(html.includes('<div class="dir-tabs" role="group" aria-label="Filter by category" hidden>') && html.includes('id="dir-q"'), 'hidden until the script runs, so without JavaScript the full table shows');
  assert.ok(html.includes('<th>Free to submit</th>') && !/Domain Rating|Dofollow/i.test(html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'))), 'no columns we have no data for');
  assert.ok(!/<img[^>]+src="https?:/i.test(html), 'no images from other sites');
  const data = rows.map(m => ({ cat: m[1], q: m[2] }));
  assert.equal(PER_PAGE, 25);
  const all = view(data);
  assert.equal(all.total, data.length);
  assert.equal(all.shown.length, Math.min(PER_PAGE, data.length));
  assert.equal(all.pages, Math.ceil(data.length / PER_PAGE));
  const lists = view(data, { cat: 'awesome' });
  assert.equal(lists.total, AWESOME_LISTS.length);
  assert.ok(view(data, { q: 'product hunt' }).total >= 1);
  assert.equal(view(data, { q: 'zzzz-nothing' }).total, 0);
  assert.equal(view(data, { page: 99 }).page, all.pages, 'a page past the end shows the last page');
});

test('the launch code card: shown until the sale ends with the code, the end date and the countdown hook; gone after', async () => {
  const { promoCard } = await import('../lib/directories.js');
  const { countdown } = await import('../public/assets/directories.js');
  const card = promoCard(BEFORE);
  assert.ok(card.includes(`<code class="dir-promo-code" id="dir-code">${LAUNCH_PROMO}</code>`));
  assert.ok(card.includes('Launch sale · 50% off') && card.includes('Ends Dec 31, 2026 at 11:59 PM Central'));
  assert.ok(card.includes(`data-ends="${SALE_ENDS}"`) && card.includes('id="dir-copy"'));
  assert.equal(promoCard(AFTER), '', 'no code shown after the sale');
  assert.ok(renderDirectories(BEFORE).includes('dir-promo') && !renderDirectories(AFTER).includes('dir-promo'));
  assert.equal(countdown(((2 * 24 + 3) * 60 + 7) * 60000 + 500), '2d 03h 07m');
  assert.equal(countdown(65 * 60000), '01h 05m');
  assert.equal(countdown(0), '');
});

test('the explainer sections: four steps, why makers use it, beyond directories, coverage from the data, and an honest FAQ', async () => {
  const { faqItems, faqJsonLd, coverage } = await import('../lib/directories.js');
  const html = renderDirectories(BEFORE);
  for (const id of ['how-h', 'why-h', 'beyond-h', 'cov-h', 'faq-h']) assert.ok(html.includes(`id="${id}"`), id);
  assert.equal((html.match(/<span class="dir-step-n">/g) || []).length, 4);
  // no claims we can't keep
  assert.ok(!/100% manual|manual process|backlink profile|forums|niche blogs/i.test(html), 'no "manual" or backlink-campaign claims');
  const faq = Object.fromEntries(faqItems(BEFORE));
  assert.match(faq['Do you sell backlinks? Will I get 100+ links?'], /^No\. We don’t sell or buy links, and we don’t promise SEO results\./);
  assert.match(faq['Can I use this if I launched on OpenOrbia?'], /paying never changes anything on OpenOrbia/);
  assert.match(faq['Is this a subscription?'], /^No\. You pay once\./);
  // the FAQ structured data says exactly what the page says
  const ld = faqJsonLd(BEFORE);
  assert.equal(ld['@type'], 'FAQPage');
  assert.deepEqual(ld.mainEntity.map(q => q.name), faqItems(BEFORE).map(([q]) => q));
  assert.ok(html.includes('"FAQPage"'));
  // coverage counts come from the list
  const cov = coverage();
  assert.ok(cov.includes(`<b>GitHub awesome lists</b><span>${AWESOME_LISTS.length}</span>`));
  assert.ok(cov.includes(`<b>Launch sites</b><span>${DIRECTORIES.filter(d => d.category === 'launch').length}</span>`));
});
