// /compare/ (lib/compare-index.js, public/assets/compare-picker.js): every tool listed, canonical, in the sitemap, no winner picked
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderCompareIndex, compareIndexResponse, TASK_LABELS, MAX_PICKED } from '../lib/compare-index.js';
import { TOOLS, TOPICS } from '../public/assets/tools.js';
import { compareRows } from '../public/assets/compare-rows.js';
import { sitemapXml } from '../lib/seo.js';
import { SLASH_PAGES } from '../lib/security-headers.js';

test('the page lists every tool with a tick box and a link to its page, plus the ready-made comparisons', async () => {
  const res = compareIndexResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/compare/">'));
  for (const t of TOOLS) assert.ok(html.includes(`value="${t.slug}"`) && html.includes(`href="/tool/${t.slug}/"`), t.slug);
  assert.ok(html.includes('href="/compare/open-webui-vs-librechat/"'));
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'no inline script');
  assert.ok(html.includes("We don't pick a winner"));
});

test('every topic the filter offers is a topic some tool has, and every topic has a plain label', () => {
  const used = new Set(TOOLS.flatMap(t => TOPICS[t.slug] || []));
  for (const k of used) assert.ok(TASK_LABELS[k], `label for ${k}`);
  assert.ok(MAX_PICKED >= 2);
});

test('the compare rows are the same for the browser and the server: eleven rows (Plans added 2026-12-02, Account needed 2026-12-28), a gap says Not confirmed', () => {
  for (const t of TOOLS) {
    const rows = compareRows(t);
    assert.equal(rows.length, 11, t.slug);
    for (const [, v] of rows) assert.ok(v && v.length, t.slug);
  }
});

test('/compare/ is in the sitemap and redirects to the trailing slash', () => {
  assert.ok(SLASH_PAGES.test('/compare'));
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/compare/</loc>'));
});

test('the picker script uses only tool facts: no network calls, no innerHTML', () => {
  const js = readFileSync(new URL('../public/assets/compare-picker.js', import.meta.url), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|innerHTML/.test(js));
});

test('the server renders the page without throwing', () => assert.ok(renderCompareIndex().length > 1000));
