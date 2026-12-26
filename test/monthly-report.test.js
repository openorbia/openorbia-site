// Monthly transparency report (lib/monthly-report.js): verified changes only, no exaggeration, one page per month with versions
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportMonths, monthReport, renderMonth, monthResponse, monthPath } from '../lib/monthly-report.js';
import { priceEvents } from '../lib/price-watch.js';
import { sitemapXml } from '../lib/seo.js';

test('every month with a version has a report, and its items are exactly that month\'s cost changes', () => {
  const months = reportMonths();
  assert.ok(months.length >= 1);
  for (const m of months) {
    const r = monthReport(m);
    const n = r.sections.reduce((a, s) => a + s.items.length, 0);
    assert.equal(n, priceEvents().filter(e => e.kind === 'money' && e.date.startsWith(m)).length, m);
    assert.ok(sitemapXml().includes(`<loc>https://www.openorbia.com${monthPath(m)}</loc>`), m);
  }
  assert.equal(monthReport('2020-01'), null);
  assert.equal(monthReport('2026-13'), null);
  assert.equal(monthResponse({ params: { month: 'nope' } }).status, 404);
});

test('direction only where the docs confirm it; free plans and removals are never called cuts', () => {
  const html = renderMonth(monthReport(reportMonths()[0]), Date.parse('2027-02-01'));
  const allowed = new Set(['Now needs a card', 'No longer needs a card', 'Card requirement no longer confirmed in the docs', 'Now needs a paid service to work', 'No longer needs a paid service', 'Paid-service need changed', 'Free plan changed', 'License changed', "Removed from OpenOrbia's list"]);
  for (const m of reportMonths()) for (const s of monthReport(m).sections) for (const e of s.items) assert.ok(allowed.has(e.headline), e.headline);
  assert.ok(html.includes('it is not a claim that the tool ended its free plan') || !monthReport(reportMonths()[0]).sections.find(s => s.id === 'left').items.length);
  assert.ok(html.includes('API access and usage limits are not tracked'));
  assert.ok(html.includes('We don&#39;t claim when or why the maker changed it') || html.includes("We don't claim when or why the maker changed it"));
  const fake = { entries: [{ date: '2027-01-01', added: [], removed: [], changed: [], counts: monthReport(reportMonths()[0]).after },
    { date: '2027-02-03', added: [], removed: [], changed: [{ slug: 'x', name: 'X', fields: [{ field: 'cardRequired', from: 'no', to: 'yes' }, { field: 'paidDeps', from: 'required', to: 'optional' }] }], counts: monthReport(reportMonths()[0]).after }] };
  const r = monthReport('2027-02', fake);
  assert.equal(r.tighter, 1); assert.equal(r.looser, 1);
});

test('the current month says it is still in progress', () => {
  const m = reportMonths()[0];
  assert.ok(renderMonth(monthReport(m), Date.parse(`${m}-20T12:00:00Z`)).includes('month in progress'));
});
