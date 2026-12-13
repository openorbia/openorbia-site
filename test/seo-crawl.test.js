// Crawl hygiene (docs/seo/SEO_FIXES.md): one address per page, and Cloudflare's pages.dev copies kept out of search results.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequest, canonicalRedirect, isPagesDev, SLASH_PAGES } from '../lib/security-headers.js';

const ok = () => new Response('<p>page</p>', { status: 200, headers: { 'content-type': 'text/html' } });
const run = (url, method = 'GET') => onRequest({ request: new Request(url, { method }), next: async () => ok() });

test('a page address without its trailing slash gets a permanent redirect to the canonical address, query kept', async () => {
  for (const [from, to] of [
    ['https://www.openorbia.com/faq', '/faq/'],
    ['https://www.openorbia.com/tool/ollama', '/tool/ollama/'],
    ['https://www.openorbia.com/launches', '/launches/'],
    ['https://www.openorbia.com/category/careers', '/category/careers/'],
    ['https://www.openorbia.com/launch/some-tool/kit', '/launch/some-tool/kit/'],
    ['https://www.openorbia.com/contact?tool=ollama', '/contact/?tool=ollama'],
  ]) {
    const res = await run(from);
    assert.equal(res.status, 301, from);
    assert.equal(res.headers.get('location'), to, from);
    assert.ok(res.headers.get('content-security-policy'), `${from}: the redirect still carries the security headers`);
  }
  assert.equal((await run('https://www.openorbia.com/tool/ollama', 'HEAD')).status, 301);
});

test('the redirect leaves alone the canonical addresses, form posts, the API, outbound links and files', async () => {
  for (const url of ['https://www.openorbia.com/faq/', 'https://www.openorbia.com/tool/ollama/', 'https://www.openorbia.com/api/vote', 'https://www.openorbia.com/api/launches',
    'https://www.openorbia.com/go/ollama', 'https://www.openorbia.com/sitemap.xml', 'https://www.openorbia.com/launches/2026-11-23/results', 'https://www.openorbia.com/unsubscribe']) {
    assert.equal(canonicalRedirect(new Request(url)), null, url);
  }
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/submit', { method: 'POST', body: 'x' })), null, 'a POST is never redirected');
  assert.equal(canonicalRedirect(undefined), null);
  assert.ok(!SLASH_PAGES.test('/api'), 'never the API');
});

test('pages.dev and preview copies say noindex; openorbia.com does not', async () => {
  assert.equal((await run('https://openorbia.pages.dev/tool/ollama/')).headers.get('x-robots-tag'), 'noindex');
  assert.equal((await run('https://launch-day.openorbia.pages.dev/faq/')).headers.get('x-robots-tag'), 'noindex');
  assert.equal((await run('https://www.openorbia.com/tool/ollama/')).headers.get('x-robots-tag'), null);
  assert.equal((await run('https://www.openorbia.com/faq/')).headers.get('x-robots-tag'), null, 'www is handled by a redirect rule in Cloudflare, not noindex');
  assert.ok(isPagesDev('openorbia.pages.dev') && !isPagesDev('openorbia.com') && !isPagesDev('notpages.dev.example.com'));
});

test('public/_headers sends noindex for the static files on pages.dev, using the patterns from the Cloudflare docs', () => {
  const t = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  assert.match(t, /^https:\/\/:project\.pages\.dev\/\*\n  X-Robots-Tag: noindex$/m);
  assert.match(t, /^https:\/\/:version\.:project\.pages\.dev\/\*\n  X-Robots-Tag: noindex$/m);
  assert.doesNotMatch(t, /^\/\*\n(?:  .*\n)*  X-Robots-Tag/m, 'never noindex for every host');
});

test('/tools/ carries every tool card in its HTML (rendered on the server), with one crawlable link per tool page', async () => {
  const { renderToolsPage } = await import('../lib/tools-page.js');
  const { TOOLS } = await import('../public/assets/tools.js');
  const html = renderToolsPage();
  const linked = new Set([...html.matchAll(/href="\/tool\/([a-z0-9-]+)\/"/g)].map(m => m[1]));
  assert.equal(linked.size, TOOLS.length, 'one crawlable link per listed tool');
});

test('/tools/ carries CollectionPage + ItemList structured data for every tool, in the order of the cards; filtered views carry none', async () => {
  const { renderToolsPage, toolsJsonLd } = await import('../lib/tools-page.js');
  const { TOOLS } = await import('../public/assets/tools.js');
  const html = renderToolsPage();
  const m = html.match(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema.org","@type":"CollectionPage"[^<]*)<\/script>/);
  assert.ok(m);
  const ld = JSON.parse(m[1]);
  assert.deepEqual(ld, toolsJsonLd());
  assert.equal(ld.url, 'https://www.openorbia.com/tools/');
  assert.equal(ld.mainEntity.numberOfItems, TOOLS.length);
  assert.deepEqual(ld.mainEntity.itemListElement.map(i => i.url), [...html.matchAll(/<h2><a href="(\/tool\/[a-z0-9-]+\/)">/g)].map(x => `https://www.openorbia.com${x[1]}`));
  assert.ok(!renderToolsPage('?for=job').includes('"@type":"CollectionPage"'));
});

test('the /tools/ meta description stays within the length search results show', async () => {
  const { renderToolsPage } = await import('../lib/tools-page.js');
  const d = renderToolsPage().match(/<meta name="description" content="([^"]*)">/)[1];
  assert.ok(d.length <= 160, `${d.length} characters`);
});
