// OpenOrbia's 2026 in review (lib/year-review.js): counted numbers only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderReview, yearFacts, reviewResponse } from '../lib/year-review.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };
import { priceEvents } from '../lib/price-watch.js';
import { TOOLS, toolBySlug } from '../public/assets/tools.js';
import { canonicalRedirect } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';

const empty = { weeks: [], closed: [], final: false, champions: [], launches: 0 };

test('the facts are counted from the list and the change log, not typed in', () => {
  const f = yearFacts();
  assert.equal(f.tools, TOOLS.length);
  assert.equal(f.noCard, TOOLS.filter(t => t.facts.cardRequired === 'no').length);
  assert.equal(f.money.length, priceEvents().filter(e => e.kind === 'money' && e.date.startsWith('2026-')).length);
  assert.ok(f.money.every(e => e.date.startsWith('2026-')));
});

test('the page says So far until the year is final, then Final, and shows the champions it is given', () => {
  const champs = [{ category: 'biz', entries: [{ rank: 1, tied: false, upvotes: 9, launch: { slug: 'x', name: 'Xtool', tagline: 't', launch_week: 2, category: 'biz' } }] }];
  const soFar = renderReview({ weeks: [{ week: 1 }, { week: 2 }], closed: [{ week: 1 }], final: false, champions: champs, launches: 40 });
  assert.ok(soFar.includes('So far') && soFar.includes('Xtool') && soFar.includes('<b>40</b> free tools launched'));
  const fin = renderReview({ weeks: [{ week: 1 }], closed: [{ week: 1 }], final: true, champions: champs, launches: 40 });
  assert.ok(fin.includes('<b>Final.</b>') && !fin.includes('noindex'));
  assert.ok(renderReview(empty).includes('The champions appear when'));
});

test('without a database it still answers, and the address is canonical and in the sitemap', async () => {
  const res = await reviewResponse({ env: {}, now: Date.parse('2026-11-01T00:00:00Z') });
  assert.equal(res.status, 200);
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/2026')).headers.get('location'), '/2026/');
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/2026/</loc>'));
});

test('a tool that left the list is named without a link, so the page never links to a missing tool page', () => {
  const html = renderReview({ weeks: [], closed: [], final: false, champions: [], launches: 0 });
  for (const e of yearFacts().money) {
    const listed = Boolean(toolBySlug(e.slug));
    assert.equal(html.includes(`href="/tool/${e.slug}/"`), listed, e.slug);
  }
});

test('once the year is over, the facts stay as they were at its end and ignore the next year', () => {
  // real = the history as it stood at the end of 2026 (the live log gains 2027 entries from 2027-01-01 on)
  const in2026 = HISTORY.entries.filter(e => e.date <= '2026-12-31');
  const real = yearFacts(2026, in2026);
  const later = { date: '2027-01-15', added: [], removed: [], rechecked: 0,
    changed: [{ slug: 'x', name: 'X', fields: [{ field: 'freeTier', from: 'a', to: 'b' }] }],
    counts: { tools: 999, card: { no: 1, yes: 2, notConfirmed: 0 }, paidService: { none: 1, optional: 1, required: 1, notStated: 0 } } };
  const f = yearFacts(2026, [...in2026, later]);
  assert.equal(f.tools, real.tools);
  assert.equal(f.noCard, real.noCard);
  assert.equal(f.factChanges, real.factChanges);
  assert.equal(f.closed, true);
  assert.equal(real.closed, false);
  const html = renderReview({ weeks: [], closed: [], final: true, champions: [], launches: 0 }, f);
  assert.ok(html.includes('on the list at the end of 2026') && html.includes('Today, <b>'));
});
