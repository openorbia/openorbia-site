// /tools/ (lib/tools-page.js): every tool on one search-first page, filtered on the server with the Launch List's rules
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToolsPage, toolsState, toolsMatching, toolsPageResponse, TOOLS_PATH } from '../lib/tools-page.js';
import { TOOLS, ROWS } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { sitemapXml } from '../lib/seo.js';

const cards = html => [...html.matchAll(/<li class="tp-card">[\s\S]*?<h2><a href="\/tool\/([a-z0-9-]+)\/">/g)].map(m => m[1]);

test('/tools/ lists every tool by default, paid-service ones labeled, with one big search and the chips', async () => {
  const res = toolsPageResponse({ request: new Request('https://www.openorbia.com/tools/') });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.equal(cards(html).length, TOOLS.length);
  assert.ok(html.includes('<form class="tp-search" action="/tools/" method="get" role="search">'));
  assert.ok(html.includes('<h1>Find your <em>free AI tool</em></h1>'));
  for (const t of TOOLS.filter(t => needsPaidService(t.facts))) assert.ok(html.slice(html.indexOf(`href="/tool/${t.slug}/"`)).split('</li>')[0].includes('Needs paid service'), t.slug);
  assert.ok(sitemapXml().includes('https://www.openorbia.com/tools/'));
  assert.ok(!html.includes('noindex'), 'the plain page is indexable');
});

test('filters work like the Launch List: search words, audience, setup, local AI, open source, runs free', () => {
  const n = s => cards(renderToolsPage(s)).length;
  assert.equal(n('?q=resume'), toolsMatching(toolsState('?q=resume')).length);
  assert.ok(n('?q=resume') > 0 && n('?q=resume') < TOOLS.length);
  assert.equal(n('?for=job'), TOOLS.filter(t => t.category === 'job').length);
  assert.equal(n('?local=1'), TOOLS.filter(t => t.localAI).length);
  assert.equal(n('?free=1'), TOOLS.filter(t => !needsPaidService(t.facts)).length);
  assert.ok(renderToolsPage('?q=zzzz-nothing').includes('No tool matches yet.'));
  assert.ok(renderToolsPage('?for=job').includes('<a rel="nofollow" class="tp-chip on" href="/tools/?for=job" aria-current="true">Job seekers</a>'));
  assert.ok(renderToolsPage('?q=resume').includes('noindex'), 'filtered views are not indexed');
});

test('search words and filters are escaped', () => {
  const html = renderToolsPage('?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E');
  assert.ok(!html.includes('<script>alert(1)</script>') && html.includes('&lt;script&gt;'));
  assert.equal(TOOLS_PATH, '/tools/');
  assert.equal(ROWS.length, TOOLS.length);
});

// Added 2026-12-02: one pricing status per tool, a pricing filter and a category filter; paid-only tools are never listed
test('pricing and category filters: every tool has one status, the statuses add up, and filters combine', async () => {
  const { PRICING, pricingStatus } = await import('../public/assets/facts.js');
  const counts = {};
  for (const t of TOOLS) { const s = pricingStatus(t.facts); assert.ok(Object.hasOwn(PRICING, s), t.slug); counts[s] = (counts[s] || 0) + 1; }
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), TOOLS.length);
  for (const [s, n] of Object.entries(counts)) assert.equal(cards(renderToolsPage(`?pricing=${s}`)).length, n, s);
  for (const t of TOOLS.filter(t => needsPaidService(t.facts))) assert.equal(pricingStatus(t.facts), 'paid-service', t.slug);
  assert.ok(!Object.values(PRICING).some(l => /paid only/i.test(l)), 'no paid-only status: those tools are not listed');
  assert.ok(renderToolsPage().includes('Paid-only tools are not listed'));
  const sec = cards(renderToolsPage('?cat=security')), secFree = cards(renderToolsPage('?cat=security&pricing=free'));
  assert.ok(sec.length > 0 && secFree.every(s => sec.includes(s)) && secFree.length <= sec.length);
  assert.equal(cards(renderToolsPage('?pricing=nonsense')).length, TOOLS.length, 'an unknown value is ignored');
});

// Added 2026-12-02 (site audit): finished Launch Weeks' results pages are in the sitemap, and long comparison titles fit 60 characters
test('the sitemap lists finished weeks\' results pages, and every comparison title fits search results', async () => {
  const { sitemapXml } = await import('../lib/seo.js');
  assert.ok(sitemapXml([], [1, 2]).includes('<loc>https://www.openorbia.com/launches/week-1/results/</loc>'));
  assert.ok(!sitemapXml([], []).includes('/results/'), 'no results page before a week has closed');
  const { COMPARISONS, compareTitle } = await import('../lib/compare.js');
  for (const c of COMPARISONS) assert.ok(compareTitle(c).length <= 60, compareTitle(c));
});

test('a search of only symbols or an emoji is the full list, not "353 tools for “%”"', () => {
  for (const q of ['%', '"', '💥', '  ']) {
    assert.equal(toolsState(`?q=${encodeURIComponent(q)}`).q, '', JSON.stringify(q));
    assert.ok(!renderToolsPage(`?q=${encodeURIComponent(q)}`).includes('tools for “'), JSON.stringify(q));
  }
  assert.equal(toolsState('?q=r%C3%A9sum%C3%A9').q, 'résumé');
});

test('a long list folds to the first 24 cards behind "Show all N tools", with every card still in the page; a short list has no button', async () => {
  const { renderToolsPage, TOOLS_SHOWN } = await import('../lib/tools-page.js');
  const all = renderToolsPage('');
  const n = all.split('<li class="tp-card">').length - 1;
  assert.ok(n > TOOLS_SHOWN);
  assert.ok(all.includes(`<p class="tp-more"><button class="btn ghost" id="tp-more" type="button" hidden>Show all ${n} tools</button></p>`));
  const css = readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8');
  assert.ok(css.includes(`.tp-grid.tp-folded>.tp-card:nth-child(n+${TOOLS_SHOWN + 1}){display:none}`), 'the CSS folds after the same number');
  const js = readFileSync(new URL('../public/assets/tools-fx.js', import.meta.url), 'utf8');
  assert.ok(js.includes(`const SHOWN = ${TOOLS_SHOWN}`), 'and so does the script');
  assert.ok(!renderToolsPage('?q=garak').includes('id="tp-more"'));
});
