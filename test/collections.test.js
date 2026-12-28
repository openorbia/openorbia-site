// /collection/self-hosted/ (lib/collections.js) and /free-ai-apis/ (lib/free-apis.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS } from '../public/assets/tools.js';
import { COLLECTIONS, COLLECTION_PATHS, collectionTools, collectionGroups, collectionResponse, isSelfHosted } from '../lib/collections.js';
import { FREE_APIS, NO_LONGER_FREE, NOT_CONFIRMED, CHECKED, freeApisResponse } from '../lib/free-apis.js';
import { sitemapXml } from '../lib/seo.js';
import { canonicalRedirect } from '../lib/security-headers.js';

const selfHosted = COLLECTIONS.find(c => c.slug === 'self-hosted');

test('self-hosted lists exactly the tools whose checked setup is self-host, or desktop apps with local AI, each once', () => {
  const want = TOOLS.filter(t => t.facts.setup === 'Install & self-host' || (t.facts.setup === 'Desktop app' && t.localAI)).map(t => t.slug).sort();
  const got = collectionTools(selfHosted).map(t => t.slug);
  assert.deepEqual([...got].sort(), want);
  assert.equal(new Set(got).size, got.length, 'no tool twice');
  assert.ok(!collectionTools(selfHosted).some(t => t.facts.setup === 'Browser, ready to use'));
  assert.ok(collectionGroups(selfHosted).every(g => g.tools.length > 0));
  assert.ok(TOOLS.filter(isSelfHosted).length >= 20, 'a real list, not a thin page');
});

test('the self-hosted page: 200, canonical, breadcrumb and ItemList JSON-LD, a link to every tool, in the sitemap; unknown collections 404', async () => {
  const res = collectionResponse({ params: { slug: 'self-hosted' } });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/collection/self-hosted/">'));
  assert.ok(html.includes('"@type":"BreadcrumbList"') && html.includes('"@type":"ItemList"'));
  for (const t of collectionTools(selfHosted)) assert.ok(html.includes(`href="/tool/${t.slug}/"`), t.slug);
  assert.match(html, /<title>[^<]{20,65}<\/title>/);
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/collection/self-hosted/</loc>'));
  // the setup and audience pages joined on 2026-12-01 (website review, item 7)
  assert.deepEqual(COLLECTION_PATHS, ['/collection/self-hosted/', '/collection/no-install/', '/collection/desktop-apps/', '/collection/local-ai/', '/collection/small-businesses/', '/collection/job-seekers/', '/collection/security-teams/', '/collection/developers/', '/collection/researchers-and-writers/', '/collection/creators-and-marketers/', '/collection/no-paid-api/']);
  assert.ok(html.includes('href="/best/free-self-hosted-ai-platforms/"'), 'links to the side-by-side /best/ page');
  assert.ok(!(await collectionResponse({ params: { slug: 'local-ai' } }).text()).includes('/best/free-self-hosted-ai-platforms/'), 'only the self-hosted page carries it');
  assert.equal(collectionResponse({ params: { slug: 'nope' } }).status, 404);
  const r = canonicalRedirect(new Request('https://www.openorbia.com/collection/self-hosted'));
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), '/collection/self-hosted/');
});

test('free AI APIs: every row is sourced on the provider’s own https page, short enough, and never guesses the card or data use', () => {
  assert.match(CHECKED, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(FREE_APIS.length >= 5);
  for (const a of [...FREE_APIS, ...NO_LONGER_FREE]) assert.match(a.url, /^https:\/\/[a-z0-9.-]+\//, a.name);
  for (const a of FREE_APIS) {
    assert.ok(a.free.length <= 80 && a.catch.length <= 90, a.name);
    assert.ok([null, 'yes', 'no'].includes(a.card), a.name);
  }
});

test('the free AI APIs page: 200, canonical, says Not confirmed where the source is silent, links every source, in the sitemap', async () => {
  const res = freeApisResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/free-ai-apis/">'));
  assert.ok(html.includes(NOT_CONFIRMED));
  for (const a of [...FREE_APIS, ...NO_LONGER_FREE]) assert.ok(html.includes(`href="${a.url}"`), a.name);
  assert.ok(html.includes('href="/tool/ollama/"') && html.includes('href="/collection/self-hosted/"'));
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/free-ai-apis/</loc>'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/free-ai-apis')).headers.get('location'), '/free-ai-apis/');
});

// Added 2026-12-01: every setup and audience page answers 200, fits search results, lists only tools that match it, and is in the sitemap
test('the setup and audience pages: 200, a title and description that fit search results, only matching tools, all in the sitemap', async () => {
  const { sitemapXml } = await import('../lib/seo.js');
  const map = sitemapXml();
  for (const c of COLLECTIONS) {
    const res = collectionResponse({ params: { slug: c.slug } });
    assert.equal(res.status, 200, c.slug);
    const html = await res.text();
    assert.ok(c.title.length <= 60 && c.description.length < 160, c.slug);
    const tools = collectionTools(c);
    assert.ok(tools.length > 0 && tools.every(c.match), c.slug);
    for (const t of tools) assert.ok(html.includes(`/tool/${t.slug}/`), `${c.slug}: ${t.slug}`);
    assert.ok(map.includes(`https://www.openorbia.com/collection/${c.slug}/`), `${c.slug} in the sitemap`);
    assert.equal(html.includes('Self-hosted AI, briefly'), c.slug === 'self-hosted', `${c.slug}: the self-hosted questions only on that page`);
    for (const o of COLLECTIONS) if (o !== c) assert.ok(html.includes(`<a href="/collection/${o.slug}/">`), `${c.slug} links to ${o.slug}`);
  }
});
