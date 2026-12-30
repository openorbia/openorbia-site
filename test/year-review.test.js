// OpenOrbia's 2026 in review (lib/year-review.js): counted numbers only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderReview, yearFacts, reviewResponse } from '../lib/year-review.js';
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
