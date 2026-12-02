// /about/ (lib/about.js) and /categories/ (lib/categories-index.js): the two hub pages search engines use for sitelinks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { aboutResponse, renderAbout } from '../lib/about.js';
import { categoriesResponse, renderCategories } from '../lib/categories-index.js';
import { MAIN_CATEGORIES, categoryHref } from '../lib/categories.js';
import { FOR_OPTIONS, TOOLS } from '../public/assets/tools.js';
import { sitemapXml } from '../lib/seo.js';
import { canonicalRedirect } from '../lib/security-headers.js';
import { headerHtml } from '../lib/header.js';
import { footerHtml } from '../lib/footer.js';
import { MARK } from '../lib/layout.js';
const AUD = { biz: '/collection/small-businesses/', job: '/collection/job-seekers/', sec: '/collection/security-teams/', dev: '/collection/developers/', research: '/collection/researchers-and-writers/', creators: '/collection/creators-and-marketers/' };   // the audience pages the menus link to (2026-12-01)

const route = p => existsSync(new URL(`../functions/${p}/index.js`, import.meta.url)) && existsSync(new URL(`../functions/${p}/_middleware.js`, import.meta.url));

test('/about/: 200, canonical, the promise, the founder, the contact addresses and counts from the Launch List', async () => {
  const res = aboutResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://openorbia.com/about/">'));
  assert.match(html, /<title>About OpenOrbia[^<]*<\/title>/);
  assert.ok(html.includes('No ads. No paid placement. No affiliate links.'));
  assert.ok(html.includes('Khaja Syed') && html.includes('href="/how-we-check/"') && html.includes('href="/how-voting-works/"'));
  assert.ok(html.includes('hello@openorbia.com') && html.includes('launch@openorbia.com'));
  assert.ok(html.includes(`${TOOLS.length} AI tools`), 'the count comes from the list');
  assert.ok(html.includes('"@type":"AboutPage"') || html.includes('"@type": "AboutPage"'));
  assert.ok(!html.includes('name="robots" content="noindex"'));
});

test('/categories/: every category page with its topics, every audience and the setups, with counts', async () => {
  const res = categoriesResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://openorbia.com/categories/">'));
  for (const c of MAIN_CATEGORIES) assert.ok(html.includes(`href="${categoryHref(c)}"`), c.key);
  for (const key of Object.keys(FOR_OPTIONS)) assert.ok(html.includes(`href="/tools/?for=${key}&amp;free=1"`), key);
  for (const href of ['/collection/no-install/', '/collection/desktop-apps/', '/collection/self-hosted/', '/free-ai-apis/']) assert.ok(html.includes(`href="${href}"`), href);
  assert.ok(!html.includes('href="/categories/"><b>'), 'the page does not list itself');
  assert.match(html, / · \d+ tools?\./);
  assert.ok(html.includes('"ItemList"'));
  assert.ok(renderCategories() === html);
});

test('both pages: routes with security headers, slash redirects, in the sitemap, linked from every page', () => {
  for (const [p, path] of [['about', '/about/'], ['categories', '/categories/']]) {
    assert.ok(route(p), `${p}: function and middleware`);
    assert.equal(canonicalRedirect(new Request(`https://openorbia.com/${p}`)).headers.get('location'), path);
    assert.ok(sitemapXml().includes(`<loc>https://openorbia.com${path}</loc>`), `${p}: sitemap`);
  }
  assert.ok(footerHtml(2026).includes('<a href="/about/">About OpenOrbia</a>'));
  // since 2026-12-02 the menus and footer point to /tools/, whose chips do the same job; /categories/ is still linked from About
  assert.ok(footerHtml(2026).includes('<a href="/tools/">All tools</a>'));
  assert.ok(renderAbout().includes('href="/categories/"'));
});
