// /best/<job>/ (lib/best.js): "free tools for a job" pages, built only from tools.js facts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEST, BEST_PATHS, bestIsValid, bestResponse, bestAnswer, bestDescription, bestChecked, bestListing, renderBest } from '../lib/best.js';
import { altRows } from '../lib/alternatives.js';
import { renderTool } from '../lib/tool-pages.js';
import { renderGuides } from '../lib/guides.js';
import { SLASH_PAGES } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';

const jsonLds = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const escHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

test('every page lists three to ten real tools with its topic and audience, never a founder tool or one kept off the homepage', () => {
  assert.ok(BEST.length >= 5);
  for (const p of BEST) assert.ok(bestIsValid(p), p.slug);
  assert.equal(new Set(BEST.map(p => p.slug)).size, BEST.length);
});

test('the tools with no card come first, and the order is otherwise the Launch List order', () => {
  const rank = t => (t.facts.cardRequired === 'no' ? 0 : t.facts.cardRequired === 'unknown' ? 1 : 2);
  for (const p of BEST) assert.deepEqual(p.tools.map(rank), [...p.tools.map(rank)].sort((a, b) => a - b), p.slug);
});

test('every cell is the value on the tool page, and the answer counts only checked facts', () => {
  for (const p of BEST) {
    const html = renderBest(p);
    for (const t of p.tools) {
      // the four fact columns the table shows (Setup is on the tool page and in the comparison pages, not here)
      for (const [label, value] of altRows(t).filter(([l]) => ['Free tier', 'Card required', 'Your data', 'The catch'].includes(l))) assert.ok(html.includes(escHtml(value)), `${p.slug} ${t.slug} ${label}`);
      assert.ok(html.includes(`href="/tool/${t.slug}/"`));
    }
    const answer = bestAnswer(p);
    assert.ok(answer.startsWith(`OpenOrbia lists ${p.tools.length} free tools`), p.slug);
    assert.ok(html.includes(escHtml(answer)), `${p.slug}: the answer is on the page`);
    const noCard = p.tools.filter(t => t.facts.cardRequired === 'no').length;
    assert.ok(noCard === p.tools.length ? answer.includes(`All ${noCard} need no card`) : answer.includes(`${noCard} of ${p.tools.length} need no card`), p.slug);
    assert.ok(!/\$\d/.test(html.slice(html.indexOf('<main'))), `${p.slug}: no prices`);
  }
});

test('title and description fit search results, and no two pages share them', () => {
  const titles = new Set(), descs = new Set();
  for (const p of BEST) {
    assert.ok(p.title.length <= 60 && /checked|free/i.test(p.title), p.slug);
    assert.ok(bestDescription(p).length <= 158, p.slug);
    assert.ok(!titles.has(p.title) && !descs.has(bestDescription(p)), p.slug);
    titles.add(p.title); descs.add(bestDescription(p));
  }
});

test('the page: 200, canonical, ItemList in page order, FAQ answer equals the visible answer, dateModified is the newest check', async () => {
  for (const p of BEST) {
    const res = bestResponse({ params: { slug: p.slug } });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes(`<link rel="canonical" href="https://www.openorbia.com/best/${p.slug}/">`));
    const ld = jsonLds(html), graph = ld.find(d => d['@graph'])['@graph'], faq = ld.find(d => d['@type'] === 'FAQPage');
    assert.deepEqual(graph.find(n => n['@type'] === 'ItemList').itemListElement.map(i => i.name), p.tools.map(t => t.name));
    assert.equal(faq.mainEntity[0].acceptedAnswer.text, bestAnswer(p));
    const modified = graph.find(n => n['@type'] === 'WebPage').dateModified;
    assert.equal(modified, bestChecked(p));
    assert.match(modified, /^\d{4}-\d{2}-\d{2}$/);
  }
  const miss = bestResponse({ params: { slug: 'nope' } });
  assert.equal(miss.status, 404);
  assert.ok((await miss.text()).includes('<meta name="robots" content="noindex">'));
});

test('security pages carry the use-only-where-allowed notice', () => {
  const sec = BEST.find(p => p.audience === 'sec');
  assert.ok(renderBest(sec).includes('Use it only where you are allowed to.'));
});

test('wired in: sitemap with lastmod, trailing-slash redirect, guides hub, tool pages and llms.txt', () => {
  const xml = sitemapXml();
  for (const p of BEST) {
    assert.ok(SLASH_PAGES.test(`/best/${p.slug}`), p.slug);
    assert.ok(xml.includes(`<loc>https://www.openorbia.com/best/${p.slug}/</loc><lastmod>${bestChecked(p)}</lastmod>`), `${p.slug} sitemap`);
    assert.ok(renderGuides().includes(`href="/best/${p.slug}/"`), `${p.slug} on /guides/`);
    for (const t of p.tools) assert.ok(renderTool(t).includes(`href="/best/${p.slug}/"`), `${t.slug} links ${p.slug}`);
  }
  assert.equal(BEST_PATHS.length, BEST.length);
  for (const t of BEST[0].tools) assert.ok(bestListing(t).some(p => p === BEST[0]));
});

test('pages added from Search Console: the self-hosted page keeps only Install & self-host tools, and counts read as English', () => {
  const sh = BEST.find(p => p.slug === 'free-self-hosted-ai-platforms');
  assert.ok(sh && sh.tools.length >= 3 && sh.tools.every(t => t.facts.setup === 'Install & self-host'));
  for (const slug of ['free-ai-job-search-tools', 'free-soc-tools']) assert.ok(BEST.some(p => p.slug === slug), slug);
  for (const p of BEST) {
    const a = bestAnswer(p);
    assert.ok(!/\b1 of \d+ (work|need)\b/.test(a), `${p.slug}: "1 of N" takes a singular verb: ${a}`);
    assert.ok(!/\b[2-9] of \d+ (works|needs)\b/.test(a), `${p.slug}: plural count takes a plural verb`);
  }
});

test('the /best/ table labels every cell for the phone card layout, and the tool name is a row header with its own style', () => {
  const html = renderBest(BEST[0]);
  assert.match(html, /<table class="dir-table best-table">/);
  const rows = html.split('<tr>').slice(2);
  assert.equal(rows.length, BEST[0].tools.length);
  for (const r of rows) for (const label of ['Free tier', 'Card', 'Your data', 'The catch', 'Checked']) assert.ok(r.includes(`data-label="${label}"`), label);
  const css = readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.best-table tbody th{') && css.includes('.best-table td::before{content:attr(data-label)'));
});
