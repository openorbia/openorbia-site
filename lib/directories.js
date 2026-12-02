// /directories/: OpenOrbia's paid directory submission service. Launching on OpenOrbia stays free; this is a separate, optional
// service where we submit a product to other launch sites and directories for the maker.
//
// The rules that keep it honest (also shown on the page):
// - Paying never changes anything on OpenOrbia: not the listing, the launch, the rank or the votes.
// - Only directories with a free way to submit, each checked on its own submit page (data/directories.json). We never pay a
//   directory's fees, and never promise a directory will accept a product or a ranking or SEO result.
// - A plan is on sale only when the checked list really has that many directories AND the founder has set its Stripe Payment
//   Link. Until then it shows "Opening soon", and while no plan is on sale the page is noindex and out of the sitemap.

import { esc } from './html.js';
import { layout } from './layout.js';
import { CONTACT_EMAIL } from './footer.js';
import { SELLER_LINE, TERMS_PATH, REFUNDS_PATH } from './terms.js';   // the seller and the terms beside the payment buttons (2026-12-01)
import { asset } from './asset-versions.js';
import { timeLabel, zoneLabel } from './voting-window.js';
import DATA from '../data/directories.json' with { type: 'json' };

const SITE = 'https://openorbia.com';
export const DIRECTORIES = DATA.directories;
// GitHub awesome lists for the pull requests in the plans; kept apart, so plan sizes count directories only
export const AWESOME_LISTS = DATA.awesome || [];

// Launch prices until the end of Dec 31, 2026 on the launch clock, then the regular prices, switched by the date with no edit.
// The page always shows both ("$14.50 launch price · $29 from Jan 1, 2027"), so the sale is real: it ends when it says, and the
// price really goes up. The sale itself (dates, code, discount) lives in lib/promo.js, shared with the bar at the top of every page.
import { SALE_ENDS, SALE_ENDS_LABEL, SALE_LAST_DAY_LABEL, onLaunchPrice, LAUNCH_PROMO, LAUNCH_DISCOUNT } from './promo.js';
export { SALE_ENDS, SALE_ENDS_LABEL, SALE_LAST_DAY_LABEL, onLaunchPrice, LAUNCH_PROMO, LAUNCH_DISCOUNT };

// One Stripe Payment Link per plan, at the regular price (https://buy.stripe.com/...). Empty until set. Until SALE_ENDS the
// buttons add LAUNCH_PROMO with Stripe's prefilled_promo_code parameter, so checkout shows the regular price, the code, and the
// launch price as the total. The code (Stripe coupon "Launch Sale") takes 50% off these two products and expires at the same
// moment, so a saved link can't get the discount after Dec 31 either.
export const PAYMENT_LINKS = { launch: 'https://buy.stripe.com/00wdRbgJG36C3Cp8K028801', max: 'https://buy.stripe.com/aFa9AV7966iO4Gtf8o28803' };
const salePrice = regular => Math.round(regular * (1 - LAUNCH_DISCOUNT) * 100) / 100;
// 14.5 -> "$14.50", 29 -> "$29"
export const money = n => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
export const isPaymentLink = u => typeof u === 'string' && /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+$/.test(u);

// size: how many checked directories the list needs before the plan opens. includes: what the customer gets, in plain words.
export const PLANS = [
  // placements: the most the plan can reach (directories + awesome lists), always "up to", because lists are used only where the
  // tool fits. Max promises every checked directory (not a fixed number), so it is honest at any size of 20 or more.
  { id: 'launch', name: 'Launch', sale: salePrice(29), regular: 29, size: 20, placements: () => 25, includes: [
    '20 directories, the best fits for your product',
    'Up to 5 GitHub awesome-list pull requests, where your tool fits',
    'Launch copy written once: tagline, short and long description, tags',
    'A report with every site and its status, within 7 days',
  ] },
  { id: 'max', name: 'Max', sale: salePrice(49), regular: 49, size: 20, best: true, placements: () => DIRECTORIES.length + AWESOME_LISTS.length, includes: [
    'Every directory on our checked list',
    'Every directory we add in the next 3 months, submitted for you free',
    'Every GitHub awesome list your tool fits',
    'A ready-to-post kit for the places only founders may post: Hacker News, Reddit, Indie Hackers, X and LinkedIn',
    'A launch article draft for your own dev.to, Hashnode or Medium',
    'A report within 14 days, a live-link check after 30 days, and we start within 1 working day',
    'Our guarantee: at least 10 live listings within 60 days, or we keep resubmitting; if we still can’t, you get a full refund',
  ] },
];
export const GUARANTEE_LISTINGS = 10, GUARANTEE_DAYS = 60;
// the report arrives within these many days of the customer confirming their details (also in the Stripe profile: "7-14 days")
export const DELIVERY_DAYS = { launch: 7, max: 14 };
// the plan's link, with the launch code added while launch prices last; '' when the plan has no link yet
export const planLink = (p, now = Date.now()) => {
  const link = PAYMENT_LINKS[p.id];
  if (!isPaymentLink(link)) return '';
  return onLaunchPrice(now) ? `${link}?prefilled_promo_code=${encodeURIComponent(LAUNCH_PROMO)}` : link;
};
export const planOnSale = (p, now = Date.now()) => DIRECTORIES.length >= p.size && isPaymentLink(PAYMENT_LINKS[p.id]);
export const anyOnSale = (now = Date.now()) => PLANS.some(p => planOnSale(p, now));
export const DIRECTORY_PATHS = anyOnSale() ? ['/directories/'] : [];

const CATEGORY = { launch: 'Launch sites', ai: 'AI tool directories', startup: 'Startup directories', software: 'Software directories', opensource: 'Open source', dev: 'Developer tools' };
const FREE = { yes: 'Free', wait: 'Free, with a waiting line' };
const ACCOUNT = { none: 'No account', email: 'Email only', account: 'Account needed' };

function plan(p, now) {
  const button = planOnSale(p, now)
    ? `<a class="dir-buy${p.best ? ' dir-buy-best' : ''}" href="${esc(planLink(p, now))}" rel="noopener" target="_blank">Get ${esc(p.name)} ↗</a>`
    : `<span class="dir-buy" aria-disabled="true">Opening soon</span>`;
  const price = onLaunchPrice(now)
    ? `<p class="dir-price">${money(p.sale)}<span> launch price</span></p><p class="dir-then">${money(p.regular)} from ${SALE_ENDS_LABEL} · 50% off until then</p>`
    : `<p class="dir-price">${money(p.regular)}<span> one time</span></p>`;
  const reach = p.best ? `Up to ${p.placements()} placements, and growing` : `Up to ${p.placements()} placements`;
  // under the smaller plan: how little more the best-value plan costs, from the prices of the day
  const best = PLANS.find(x => x.best);
  const nudge = !p.best && best ? `<p class="dir-then">Want everything? ${esc(best.name)} is ${money(onLaunchPrice(now) ? best.sale - p.sale : best.regular - p.regular)} more.</p>` : '';
  return `<div class="dir-plan${p.best ? ' dir-best' : ''}">${p.best ? '<span class="dir-ribbon">Best value</span>' : ''}<p class="dir-name-k">${esc(p.name)}</p>${price}<p class="dir-reach">${reach}</p><ul class="dir-inc">${p.includes.map(i => `<li>${esc(i)}</li>`).join('')}</ul><div class="dir-buy-row">${button}${nudge}</div></div>`;
}

// the newest check date across the list, as "Nov 29, 2026"
const lastChecked = () => {
  const d = [...DIRECTORIES, ...AWESOME_LISTS].map(x => x.checked).sort().at(-1);
  return d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
};

// The catalog as one table: every directory, then every GitHub awesome list, with category tabs and a search box
// (public/assets/directories.js). Without JavaScript the full table shows. No logos from other sites (the Content Security
// Policy only allows our own images), so each row has a letter tile; no Domain Rating or dofollow columns, which we don't have.
const TAB_LABEL = { ...CATEGORY, launch: 'Launch', ai: 'AI', software: 'Software', startup: 'Startup', opensource: 'Open source', dev: 'Dev tools', awesome: 'GitHub lists' };
const ROW_CATEGORY = { ...CATEGORY, awesome: 'GitHub list' };
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const shortName = d => (d.category === 'awesome' ? d.name.split('/').pop() : d.name);

function catalog() {
  const rows = [...DIRECTORIES, ...AWESOME_LISTS.map(d => ({ ...d, category: 'awesome' }))];
  const tabs = ['all', ...Object.keys(TAB_LABEL).filter(k => rows.some(r => r.category === k))];
  const tab = k => `<button type="button" class="dir-tab" data-cat="${k}" aria-pressed="${k === 'all'}">${esc(k === 'all' ? 'All' : TAB_LABEL[k])} <span>${k === 'all' ? rows.length : rows.filter(r => r.category === k).length}</span></button>`;
  const row = (d, i) => {
    const where = d.category === 'awesome' ? d.name : host(d.url);
    const need = d.category === 'awesome' ? 'GitHub account' : (ACCOUNT[d.account] || d.account);
    return `<tr data-cat="${esc(d.category)}" data-q="${esc(`${d.name} ${where} ${ROW_CATEGORY[d.category] || ''} ${d.notes || ''}`.toLowerCase())}">
        <td class="dir-n">${i + 1}</td>
        <td><div class="dir-name"><span class="dir-tile" aria-hidden="true">${esc(shortName(d).replace(/[^A-Za-z0-9]/g, '').charAt(0).toUpperCase() || '·')}</span><span><a href="${esc(d.url)}" rel="noopener" target="_blank">${esc(shortName(d))} ↗</a><small>${esc(where)}</small></span></div>${d.notes ? `<p class="dir-note" title="${esc(d.notes)}">${esc(d.notes)}</p>` : ''}</td>
        <td><span class="dir-pill">${esc(ROW_CATEGORY[d.category] || d.category)}</span></td>
        <td class="dir-free">${esc(FREE[d.free] || d.free)}</td>
        <td>${esc(need)}</td>
      </tr>`;
  };
  return `<div class="dir-tools">
      <div class="dir-tabs" role="group" aria-label="Filter by category" hidden>${tabs.map(tab).join('')}</div>
      <input class="dir-search" id="dir-q" type="search" placeholder="Search directories…" aria-label="Search directories" maxlength="60" autocomplete="off" hidden>
    </div>
    <div class="dir-table-wrap"><table class="dir-table">
      <thead><tr><th>#</th><th>Directory</th><th>Category</th><th>Free to submit</th><th>What you need</th></tr></thead>
      <tbody>
      ${rows.map(row).join('\n      ')}
      </tbody>
    </table></div>
    <p class="dir-none" id="dir-none" hidden>No directory matches. Try another word.</p>
    <div class="dir-pager" id="dir-pager" hidden><span id="dir-showing"></span><nav aria-label="Pages" id="dir-pages"></nav></div>
    <p class="tool-note">GitHub lists are for the pull requests in each plan: each accepts pull requests from anyone, and we only suggest your tool where it fits the list's topic and rules.</p>`;
}


// ---- the page's explainer sections ----

const ICON = {
  clock: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm-1 3v5.4l4.2 2.5 1-1.7-3.2-1.9V8h-2Z"/>',
  hand: '<path d="M3 11.5 20.5 4l-4.3 16-5-4.7-3 3.2.4-4.8L3 11.5Zm6.4 2.6 6.9-6.6-9.1 5.4 2.2 1.2Z"/>',
  filter: '<path d="M4 5h16l-6 7.3V19l-4-2v-4.7L4 5Z"/>',
  report: '<path d="M6 2h9l5 5v15H6V2Zm8 1.5V8h4.5L14 3.5ZM9 12v2h8v-2H9Zm0 4v2h6v-2H9Z"/>',
};
const icon = k => '<span class="dir-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20">' + ICON[k] + '</svg></span>';

export function howItWorks() {
  const steps = [
    ['Choose a plan', 'Launch for the 20 best-fitting directories, or Max for every directory on our list and more.'],
    ['Tell us your product', 'At checkout, enter your product’s name and website. We email you within 2 working days to confirm the details.'],
    ['We submit it', 'One by one, with a person watching every submission, following each site’s rules. Never a bulk bot.'],
    ['Get your report', 'Every site, its status and the live links we check, within ' + DELIVERY_DAYS.launch + ' days for Launch and ' + DELIVERY_DAYS.max + ' days for Max.'],
  ];
  return '<section class="hwc-sec" aria-labelledby="how-h">\n    <h2 id="how-h">How it works</h2>\n    <ol class="dir-steps">' +
    steps.map(([t, d], i) => '<li><span class="dir-step-n">' + String(i + 1).padStart(2, '0') + '</span><b>' + esc(t) + '</b><p>' + esc(d) + '</p></li>').join('') +
    '</ol>\n  </section>';
}

export function whyMakers() {
  const items = [
    ['clock', 'Save hours', 'No accounts to create, forms to fill, descriptions to rewrite or submissions to track across dozens of sites.'],
    ['hand', 'Done one by one', 'Each submission is filled in individually, with a person watching. We follow every site’s own rules.'],
    ['filter', 'Only sites that fit', 'Directories with a free way to submit, checked on their own pages, picked for your kind of product.'],
    ['report', 'A clear report', 'Where your product was submitted, the status of each one, and the live links we check.'],
  ];
  return '<section class="hwc-sec dir-why" aria-labelledby="why-h">\n    <div><h2 id="why-h">Why makers use this</h2><p class="dir-why-t">Repetitive work, handled.</p></div>\n    <div class="dir-why-grid">' +
    items.map(([k, t, d]) => '<div>' + icon(k) + '<b>' + esc(t) + '</b><p>' + esc(d) + '</p></div>').join('') +
    '</div>\n  </section>';
}

export function beyond() {
  return '<section class="hwc-sec" aria-labelledby="beyond-h">\n    <h2 id="beyond-h">More than directories</h2>\n' +
    '    <p>Depending on your product and plan, we also do the things around a launch that take the most time. Each one only where it fits, and each result goes in your report.</p>\n' +
    '    <ul class="dir-chips"><li>GitHub awesome lists: pull requests where your tool fits the list</li><li>A ready-to-post kit for Hacker News, Reddit, Indie Hackers, X and LinkedIn, which you post yourself</li><li>A launch article draft for your own dev.to, Hashnode or Medium</li></ul>\n' +
    '    <p class="tool-note">We don’t sell links, and we don’t post as you in places where only founders may post.</p>\n  </section>';
}

export function coverage() {
  const all = [...DIRECTORIES, ...AWESOME_LISTS.map(d => ({ ...d, category: 'awesome' }))];
  const cats = Object.entries({ ...CATEGORY, awesome: 'GitHub awesome lists' }).map(([k, label]) => [label, all.filter(d => d.category === k).length]).filter(([, n]) => n);
  return '<section class="hwc-sec" aria-labelledby="cov-h">\n    <h2 id="cov-h">Coverage</h2>\n    <p>The kinds of places we submit to, picked around your product. We don’t pad your report with sites that don’t fit.</p>\n    <ul class="dir-cov">' +
    cats.map(([label, n]) => '<li><b>' + esc(label) + '</b><span>' + n + '</span></li>').join('') + '</ul>\n  </section>';
}

// question, answer (plain text; the FAQ structured data uses the same words)
export function faqItems(now = Date.now()) {
  const launch = PLANS.find(p => p.id === 'launch'), max = PLANS.find(p => p.id === 'max');
  return [
    ['What’s included?', 'Launch: ' + launch.includes.join('; ') + '. Max: ' + max.includes.join('; ') + '.'],
    ['Which sites do you submit to?', 'The directories and GitHub lists in the table on this page, every one checked on its own submit page. The list is public, so you can see it before you buy.'],
    ['How many directories will you submit my product to?', 'Launch: the 20 that fit your product best, plus up to 5 GitHub awesome lists. Max: every directory on our checked list (' + DIRECTORIES.length + ' today) and every GitHub list your tool fits.'],
    ['Do you sell backlinks? Will I get 100+ links?', 'No. We don’t sell or buy links, and we don’t promise SEO results. Many directories link to the products they list, some with followed links and some without; that is each site’s choice.'],
    ['Are the submissions made by hand?', 'Each submission is filled in individually, with a person watching every one, and never by a bulk bot. We follow each site’s own rules.'],
    ['Is every submission to a different site?', 'Yes: one submission per site for your product.'],
    ['Is being listed guaranteed?', 'Each directory decides for itself, so no single listing is guaranteed. Max comes with our guarantee: at least ' + GUARANTEE_LISTINGS + ' live listings within ' + GUARANTEE_DAYS + ' days, or we keep resubmitting; if we still can’t, you get a full refund.'],
    ['How long does it take?', 'Launch is done within ' + DELIVERY_DAYS.launch + ' days, Max within ' + DELIVERY_DAYS.max + ', from when you confirm your details. Some directories have their own waiting lines; your report shows which ones are still waiting.'],
    ['What if my product is already listed on a directory?', 'We skip it and say so in your report.'],
    ['Which products can I submit?', 'Apps, AI tools, websites and open-source projects with a working website. Some directories have their own rules (for example, open source only), and we only use those where your product fits.'],
    ['Is this a subscription?', 'No. You pay once.'],
    ['Can I use this if I launched on OpenOrbia?', 'Yes. It’s a separate service: paying never changes anything on OpenOrbia, not your listing, your launch, your rank or your votes. Launching on OpenOrbia stays free.'],
    ['Can I get a refund?', 'A full refund if you ask before we start. Once we’ve started, we resubmit anything that gets stuck instead, and Max’s guarantee still applies.'],
    ['Do I need to add badges to my site?', 'No. A few free directories ask for a small badge or link on your site; we ask you first and skip them if you say no.'],
    ['Questions before ordering?', 'Email ' + CONTACT_EMAIL + '.'],
  ];
}

export function faqSection(now = Date.now()) {
  return '<section class="hwc-sec" aria-labelledby="faq-h">\n    <h2 id="faq-h">Questions</h2>\n    <div class="dir-faq">' +
    faqItems(now).map(([q, a]) => '<details><summary>' + esc(q) + '</summary><p>' + esc(a).replace(esc(CONTACT_EMAIL), '<a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>') + '</p></details>').join('') +
    '</div>\n  </section>';
}

export const faqJsonLd = (now = Date.now()) => ({
  '@context': 'https://schema.org', '@type': 'FAQPage',
  mainEntity: faqItems(now).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

// The launch code, shown while it lasts: the code, a copy button and a countdown (public/assets/directories.js counts down and
// copies; without JavaScript the card shows the code and the end date). Gone after SALE_ENDS, when Stripe expires the code too.
export function promoCard(now = Date.now()) {
  if (!onLaunchPrice(now)) return '';
  const pct = Math.round(LAUNCH_DISCOUNT * 100);
  return `<div class="dir-promo" role="note" aria-label="Launch sale code">
      <p class="dir-promo-k"><span class="dir-promo-dot" aria-hidden="true"></span>Launch sale · ${pct}% off</p>
      <div class="dir-promo-row"><code class="dir-promo-code" id="dir-code">${esc(LAUNCH_PROMO)}</code><button type="button" class="dir-promo-copy" id="dir-copy" data-code="${esc(LAUNCH_PROMO)}" hidden>Copy</button></div>
      <p class="dir-promo-t">Ends ${esc(SALE_LAST_DAY_LABEL)} at ${esc(`${timeLabel(SALE_ENDS - 60000)} ${zoneLabel(SALE_ENDS - 60000)}`)}<span class="dir-countdown" id="dir-countdown" data-ends="${SALE_ENDS}" hidden></span></p>
      <p class="dir-promo-n">Applied for you when you click <b>Get Launch</b> or <b>Get Max</b>.</p>
    </div>`;
}

export function renderDirectories(now = Date.now()) {
  const n = DIRECTORIES.length;
  const body = `<div class="hwc">
  <section aria-labelledby="dir-h">
    <span class="badge"><i></i>For makers</span>
    <h1 id="dir-h">Launch <em>everywhere</em>.</h1>
    <p class="hwc-sub">Launching on OpenOrbia is free, and always will be. When you're ready for more, we'll submit your product to other launch sites and directories for you, one by one, following each site's rules.</p>
    <p class="hwc-note" role="note"><b>An optional, separate service.</b> Submitting your product to other directories does not affect your OpenOrbia listing, launch eligibility, ranking or votes.</p>
    ${promoCard(now)}
  </section>

  <section class="hwc-sec" aria-labelledby="plans-h">
    <h2 id="plans-h">Plans</h2>
    <div class="dir-plans">${PLANS.map(p => plan(p, now)).join('')}</div>
    <p class="tool-note dir-seller">${esc(SELLER_LINE)} <a href="${TERMS_PATH}">Terms</a> · <a href="${REFUNDS_PATH}">Refund policy</a></p>
    <p class="tool-note">One-time payment.${onLaunchPrice(now) ? ` Launch prices end on ${SALE_LAST_DAY_LABEL}.` : ''} Our checked list has ${n} director${n === 1 ? 'y' : 'ies'} and ${AWESOME_LISTS.length} GitHub awesome lists today, and grows every week.</p>
    <div class="dir-promises">
      <div><p class="k">One-time payment</p><p>No subscription. No recurring fees.</p></div>
      <div><p class="k">Done one by one</p><p>Each submission is filled in individually, with a person watching. Never a bulk bot.</p></div>
      <div><p class="k">Live-link report</p><p>Where your product was submitted, the status of each one, and the live links we check.</p></div>
    </div>
  </section>

  <section class="hwc-sec" aria-labelledby="rules-h">
    <h2 id="rules-h">Our rules</h2>
    <ul class="mk-list">
      <li><b>Paying never changes anything on OpenOrbia.</b> Not your listing, your launch, your rank or your votes. Launching on OpenOrbia stays free for everyone.</li>
      <li>We only use directories with a free way to submit, and we check each one on its own submit page. We don't pay directory fees, and we don't buy links.</li>
      <li>We submit like a person would, following each site's rules. Directories decide for themselves, so we can't promise any site will list you, and we don't promise rankings or SEO results.</li>
      <li>Some directories send you an email to confirm, or ask you to claim the listing. Some free plans need a small badge on your site; we only use those if you say yes.</li>
      <li>GitHub awesome-list pull requests follow each list's contribution rules, and the list's maintainers decide. Posts for Hacker News, Reddit and the other founder-only places are written for you to post yourself: we never post as you.</li>
    </ul>
  </section>

  ${howItWorks()}

  ${whyMakers()}

  ${beyond()}

  ${coverage()}

  <section class="hwc-sec" aria-labelledby="list-h">
    <h2 id="list-h">Where we submit</h2>
    <p>Launch sites, AI and software directories, developer and open-source directories, and GitHub awesome lists. Each one checked on its own submit page. The list is public, so you can also submit yourself, for free.</p>
    <dl class="dir-stats">
      <div><dt>Directories</dt><dd>${n}</dd></div>
      <div><dt>GitHub awesome lists</dt><dd>${AWESOME_LISTS.length}</dd></div>
      <div><dt>Free to submit</dt><dd>100%</dd></div>
      <div><dt>Last checked</dt><dd>${esc(lastChecked())}</dd></div>
    </dl>
    ${catalog()}
  </section>

  ${faqSection()}

  <p class="back"><a href="/submit/">Launch on OpenOrbia, free →</a> · <a href="/makers/">For makers</a></p>
</div>
<script type="module" src="${asset('directories.js')}"></script>`;
  return layout({
    title: 'Launch everywhere: directory submission for makers | OpenOrbia',
    description: 'Launching on OpenOrbia is free. Our optional service submits your product to checked launch sites and directories, following each site’s rules.',
    path: '/directories/',
    body,
    noindex: !anyOnSale(now),
    jsonLd: faqJsonLd(now),
  });
}

export const directoriesResponse = (now = Date.now()) => new Response(renderDirectories(now), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
