// /tools/ (lib/tools-page.js): every tool on one search-first page, filtered on the server with the Launch List's rules
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToolsPage, toolsState, toolsMatching, toolsPageResponse, TOOLS_PATH } from '../lib/tools-page.js';
import { TOOLS, ROWS } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { sitemapXml } from '../lib/seo.js';

const cards = html => [...html.matchAll(/<li class="tp-card">[\s\S]*?<h2><a href="\/tool\/([a-z0-9-]+)\/">/g)].map(m => m[1]);

test('/tools/ lists every tool by default, paid-service ones labeled, with one big search and the chips', async () => {
  const res = toolsPageResponse({ request: new Request('https://openorbia.com/tools/') });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.equal(cards(html).length, TOOLS.length);
  assert.ok(html.includes('<form class="tp-search" action="/tools/" method="get" role="search">'));
  assert.ok(html.includes('<h1>Find your free <em>AI tool</em></h1>'));
  for (const t of TOOLS.filter(t => needsPaidService(t.facts))) assert.ok(html.slice(html.indexOf(`href="/tool/${t.slug}/"`)).split('</li>')[0].includes('Needs paid service'), t.slug);
  assert.ok(sitemapXml().includes('https://openorbia.com/tools/'));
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
  assert.ok(renderToolsPage('?for=job').includes('<a class="tp-chip on" href="/tools/?for=job" aria-current="true">Job seekers</a>'));
  assert.ok(renderToolsPage('?q=resume').includes('noindex'), 'filtered views are not indexed');
});

test('search words and filters are escaped', () => {
  const html = renderToolsPage('?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E');
  assert.ok(!html.includes('<script>alert(1)</script>') && html.includes('&lt;script&gt;'));
  assert.equal(TOOLS_PATH, '/tools/');
  assert.equal(ROWS.length, TOOLS.length);
});
