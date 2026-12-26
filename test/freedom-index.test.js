// The AI Freedom Index (lib/freedom-index.js): a grade built only from each tool's own facts, with data downloads under CC BY 4.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { freedomOf, freedomRows, findings, renderFreedom, freedomCsv, freedomJsonResponse, freedomCsvResponse, MARKS, FREEDOM_PATH } from '../lib/freedom-index.js';
import { sitemapXml } from '../lib/seo.js';

test('every mark comes from the tool page facts, and the score is the number of marks', () => {
  for (const t of TOOLS.filter(x => !x.founder)) {
    const r = freedomOf(t);
    assert.equal(r.marks.noCard, t.facts.cardRequired === 'no', t.slug);
    assert.equal(r.marks.noPaidKey, !!t.facts.paidDeps && !needsPaidService(t.facts), t.slug);
    assert.equal(r.marks.openSource, t.badge === 'os', t.slug);
    assert.equal(r.score, Object.values(r.marks).filter(Boolean).length);
    assert.equal(r.commercialUse, t.badge === 'os' ? 'Allowed by its open-source license' : 'Check the terms (not graded)');
  }
});

test('no founder tool, sorted by score, and the findings add up', () => {
  const rows = freedomRows();
  assert.ok(!rows.some(r => TOOLS.find(t => t.slug === r.slug).founder));
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].score >= rows[i].score);
  const f = findings(rows);
  assert.equal(f.byScore.reduce((a, b) => a + b.n, 0), rows.length);
  assert.ok(f.fullyFree <= f.noCard && f.fullyFree <= f.noPaidKey);
});

test('the page: every tool linked, methodology, citation licence, downloads, in the sitemap', async () => {
  const html = renderFreedom();
  for (const r of freedomRows()) assert.ok(html.includes(`href="/tool/${r.slug}/"`), r.slug);
  for (const m of MARKS) assert.ok(html.includes(m.label));
  assert.ok(html.includes('CC BY 4.0') && html.includes('/api/ai-freedom-index.csv') && html.includes('/api/ai-freedom-index.json'));
  assert.ok(html.includes('Nobody can pay for a mark'));
  assert.ok(html.includes(`<link rel="canonical" href="https://www.openorbia.com${FREEDOM_PATH}">`));
  assert.ok(sitemapXml().includes(`<loc>https://www.openorbia.com${FREEDOM_PATH}</loc>`));
});

test('downloads: one CSV row per tool with quoted cells, JSON with licence and attribution, open to other sites', async () => {
  const csv = freedomCsv().trim().split('\n');
  assert.equal(csv.length, freedomRows().length + 1);
  assert.match(csv[0], /^name,url,category,score,noCard,noPaidKey,yourData,openSource,checked,/);
  const j = await freedomJsonResponse().json();
  assert.equal(j.license, 'CC BY 4.0');
  assert.equal(j.tools.length, freedomRows().length);
  const res = freedomCsvResponse();
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.match(res.headers.get('content-type'), /^text\/csv/);
});
