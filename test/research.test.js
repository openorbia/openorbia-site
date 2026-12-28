// OpenOrbia Research (lib/research.js): every number from the graded facts, headlines only when supported, charts and data free to reuse
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allTally, tally, categoryTallies, headlines, HEADLINES, categoryLead, CHARTS, renderResearch, researchData, chartResponse, RESEARCH_PATH } from '../lib/research.js';
import { freedomRows, findings } from '../lib/freedom-index.js';
import { sitemapXml } from '../lib/seo.js';

test('the overall numbers match the AI Freedom Index exactly', () => {
  const s = allTally(), f = findings();
  for (const k of ['n', 'fullyFree', 'noCard', 'noPaidKey', 'yourData', 'openSource', 'checked']) assert.equal(s[k], f[k], k);
  assert.equal(s.allFive, f.byScore.find(b => b.score === 5).n);
  assert.equal(s.byScore.reduce((a, b) => a + b.n, 0), s.n);
});

test('a headline appears only when its numbers support it, and always says "OpenOrbia\'s list"', () => {
  const none = tally([]);
  assert.ok(!headlines(none).length, 'no data, no headlines');
  const live = headlines();
  for (const h of live) assert.match(h.text, /OpenOrbia's list|listed tools/);
  const noPaid = { ...allTally(), needsPaid: 0 };
  assert.ok(!headlines(noPaid).some(h => h.id === 'hidden-cost'));
  assert.equal(HEADLINES.length >= live.length, true);
});

test('a category lead is claimed only when it is 5 points clear', () => {
  const mk = (name, n, fullyFree) => ({ name, n, fullyFree });
  assert.equal(categoryLead([mk('A', 20, 15), mk('B', 20, 15)]), null);
  assert.equal(categoryLead([mk('A', 50, 40), mk('B', 50, 38)]), null, '4 points is not clear');
  assert.equal(categoryLead([mk('A', 20, 19), mk('B', 20, 10)]).name, 'A');
  assert.equal(categoryLead([mk('A', 5, 5), mk('B', 20, 10)]), null, 'tiny categories never lead');
});

test('charts: SVG with the source on it, nothing from outside; unknown ids 404', async () => {
  for (const [id, c] of Object.entries(CHARTS)) {
    const svg = c.build();
    assert.ok(svg.startsWith('<svg') && svg.includes('Source: OpenOrbia AI Freedom Index'), id);
    assert.ok(!/https?:\/\//.test(svg.replace('http://www.w3.org/2000/svg', '')), id);
    const r = chartResponse({ params: { file: `${id}.svg` } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /^image\/svg\+xml/);
  }
  assert.equal(chartResponse({ params: { file: 'nope.svg' } }).status, 404);
  assert.equal(chartResponse({ params: { file: '../x.svg' } }).status, 404);
});

test('the page: categories, charts, history, method, data links; the JSON carries the same numbers', () => {
  const html = renderResearch();
  for (const c of categoryTallies()) assert.ok(html.includes(`data-rs-group="${c.slug}"`), c.slug);
  for (const id of Object.keys(CHARTS)) assert.ok(html.includes(`/research/chart/${id}.svg`));
  assert.ok(html.includes('href="/api/research.json"') && html.includes('CC BY 4.0'));
  assert.ok(!/<script\b(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline script');
  const d = researchData();
  assert.equal(d.overall.n, freedomRows().length);
  assert.ok(d.history.length > 1);
  assert.ok(sitemapXml().includes(`<loc>https://www.openorbia.com${RESEARCH_PATH}</loc>`));
});
