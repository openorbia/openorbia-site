// /will-it-run/ (lib/will-it-run.js, lib/ram-needs.js, public/assets/will-it-run.js): verdicts only from RAM needs the docs state
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { RAM_NEEDS, ramVerdict, RAM_CHECKED } from '../lib/ram-needs.js';
import { renderWillItRun, willItRunResponse, RAM_CHOICES, DEFAULT_RAM } from '../lib/will-it-run.js';
import { TOOLS, toolBySlug } from '../public/assets/tools.js';
import { formatChecked } from '../public/assets/facts.js';
import { SLASH_PAGES, canonicalRedirect } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';
import { footerHtml } from '../lib/footer.js';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('every RAM need is a real local-AI tool with a quote, an https source and at least one stated number; Ollama is not guessed', () => {
  assert.ok(formatChecked(RAM_CHECKED));
  for (const n of RAM_NEEDS) {
    const t = toolBySlug(n.slug);
    assert.ok(t && t.localAI && !t.founder, n.slug);
    assert.ok(n.minGB || n.recommendedGB, `${n.slug}: a stated number`);
    for (const v of [n.minGB, n.recommendedGB]) assert.ok(v === null || (Number.isInteger(v) && v > 0), n.slug);
    if (n.minGB && n.recommendedGB) assert.ok(n.minGB <= n.recommendedGB, n.slug);
    assert.match(n.source, /^https:\/\//);
    assert.ok(n.quote.length > 10, n.slug);
    // each number shown appears in the quote, so the page never says more than the docs
    for (const v of [n.minGB, n.recommendedGB].filter(Boolean)) assert.ok(n.quote.includes(String(v)), `${n.slug}: ${v} is in the quote`);
  }
  assert.ok(!RAM_NEEDS.some(n => n.slug === 'ollama'), 'Ollama docs state no RAM need');
});

test('verdicts: too heavy only below a stated minimum; below a recommendation is a warning; meeting it is fine', () => {
  const jan = { minGB: 8, recommendedGB: 16 }, rec = { minGB: null, recommendedGB: 16 }, min = { minGB: 8, recommendedGB: null };
  assert.deepEqual([4, 8, 16, 32].map(r => ramVerdict(jan, r).level), ['no', 'slow', 'ok', 'ok']);
  assert.deepEqual([4, 8, 16].map(r => ramVerdict(rec, r).level), ['slow', 'slow', 'ok'], 'no minimum stated: never "too heavy"');
  assert.deepEqual([4, 8, 64].map(r => ramVerdict(min, r).level), ['no', 'ok', 'ok']);
  assert.equal(ramVerdict(rec, 8).text, 'Below the 16 GB the docs recommend (they give no minimum)');
});

test('the browser script reaches the same verdicts as the server for every choice', () => {
  const rows = RAM_NEEDS.map(n => {
    const els = { verdict: { className: '', firstElementChild: { textContent: '' } }, text: { textContent: '' }, ram: { textContent: '' } };
    return { n, els, row: { dataset: { min: n.minGB ? String(n.minGB) : '', rec: n.recommendedGB ? String(n.recommendedGB) : '' },
      querySelector: s => (s === '[data-verdict]' ? els.verdict : s === '[data-verdict-text]' ? els.text : els.ram) } };
  });
  const choices = RAM_CHOICES.map(g => ({ value: String(g), checked: g === DEFAULT_RAM, listeners: [], addEventListener(t, fn) { this.listeners.push(fn); } }));
  const status = { textContent: '' };
  const document = { getElementById: id => (id === 'wir-list' ? { querySelectorAll: () => rows.map(r => r.row) } : id === 'wir-status' ? status : null), querySelectorAll: () => choices };
  vm.runInNewContext(file('public/assets/will-it-run.js'), { document, Number, String });
  for (const c of choices) {
    choices.forEach(x => { x.checked = x === c; });
    c.listeners.forEach(fn => fn());
    for (const r of rows) {
      const v = ramVerdict(r.n, Number(c.value));
      assert.equal(r.els.verdict.className, `wir-verdict wir-${v.level}`, `${r.n.slug} @${c.value}`);
      assert.equal(r.els.text.textContent, v.text);
      assert.equal(r.els.ram.textContent, c.value);
    }
    assert.match(status.textContent, new RegExp(`^With ${c.value} GB\\. Meets the stated need: \\d+\\. Below what is recommended: \\d+\\. Below a stated minimum: \\d+\\.$`));
  }
});

test('the page: the picker, each stated need with its quote and source, the tools whose docs say nothing, and no device reading', async () => {
  const res = willItRunResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/will-it-run/">'));
  for (const g of RAM_CHOICES) assert.ok(html.includes(`<input type="radio" name="ram" value="${g}"`), `${g} GB`);
  for (const n of RAM_NEEDS) assert.ok(html.includes(`href="${n.source}"`) && html.includes(`href="/tool/${n.slug}/"`), n.slug);
  const silent = html.slice(html.indexOf('id="wir-silent-h"'));
  for (const t of TOOLS.filter(t => t.localAI && !t.founder && !RAM_NEEDS.some(n => n.slug === t.slug))) assert.ok(silent.includes(`href="/tool/${t.slug}/"`), `${t.slug} listed as not stated`);
  assert.ok(silent.includes('href="/tool/ollama/"'));
  assert.ok(!silent.includes('href="/tool/soc-range/"'), 'no founder tool');
  const js = file('public/assets/will-it-run.js');
  for (const banned of ['deviceMemory', 'navigator.gpu', 'fetch(', 'localStorage', 'innerHTML']) assert.ok(!js.includes(banned), banned);
  assert.ok(renderWillItRun().includes('id="wir-status" role="status" aria-live="polite"'));
});

test('routing: trailing-slash redirect, sitemap, footer', () => {
  assert.ok(SLASH_PAGES.test('/will-it-run'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/will-it-run')).headers.get('location'), '/will-it-run/');
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/will-it-run/</loc>'));
  assert.ok(footerHtml(2026).includes('<a href="/will-it-run/">Will it run on my PC?</a>'));
});
