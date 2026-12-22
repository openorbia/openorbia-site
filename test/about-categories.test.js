// /about/ (lib/about.js), /guides/ (lib/guides.js), and /categories/, which redirects to /tools/ since 2026-12-02
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { aboutResponse, renderAbout } from '../lib/about.js';
import { categoriesRedirect } from '../functions/categories/index.js';
import { renderGuides, GUIDES } from '../lib/guides.js';
import { ALTERNATIVES, alternativeHref } from '../lib/alternatives.js';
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
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/about/">'));
  assert.match(html, /<title>About OpenOrbia[^<]*<\/title>/);
  assert.ok(html.includes('Zero pay-to-play rankings. Every tool must pass our free-tier verification before it can ever be listed or featured. No affiliate links.'));
  assert.ok(html.includes('Khaja Syed') && html.includes('href="/how-we-check/"') && html.includes('href="/how-voting-works/"'));
  assert.ok(html.includes('hello@openorbia.com') && html.includes('launch@openorbia.com'));
  assert.ok(html.includes(`${TOOLS.length} AI tools`), 'the count comes from the list');
  assert.ok(html.includes('"@type":"AboutPage"') || html.includes('"@type": "AboutPage"'));
  assert.ok(!html.includes('name="robots" content="noindex"'));
});

test('/categories/ redirects to /tools/ for good, keeping the filters, and is no longer in the sitemap or linked', () => {
  for (const u of ['https://www.openorbia.com/categories/', 'https://www.openorbia.com/categories']) {
    const res = categoriesRedirect(new Request(u));
    assert.equal(res.status, 301);
    assert.equal(res.headers.get('location'), '/tools/');
  }
  assert.equal(categoriesRedirect(new Request('https://www.openorbia.com/categories/?for=job&q=resume')).headers.get('location'), '/tools/?for=job&q=resume');
  assert.ok(!sitemapXml().includes('/categories/'));
  for (const html of [renderAbout(), headerHtml(MARK), footerHtml(2026)]) assert.ok(!html.includes('href="/categories/"'));
});

test('/guides/: every guide, every free-alternatives page and comparisons, as cards', () => {
  const html = renderGuides();
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/guides/">'));
  for (const g of GUIDES) assert.ok(html.includes(`<a class="hub-card" href="${g.href}">`), g.href);
  for (const a of ALTERNATIVES) assert.ok(html.includes(`href="${alternativeHref(a)}"`), a.slug);
  assert.ok(html.includes('href="/compare/"'));
  assert.ok(html.includes('"CollectionPage"') && html.includes('"BreadcrumbList"'));
});

test('About and Guides: routes with security headers, slash redirects, in the sitemap, linked from the footer', () => {
  for (const [p, path] of [['about', '/about/'], ['guides', '/guides/']]) {
    assert.ok(route(p), `${p}: function and middleware`);
    assert.equal(canonicalRedirect(new Request(`https://www.openorbia.com/${p}`)).headers.get('location'), path);
    assert.ok(sitemapXml().includes(`<loc>https://www.openorbia.com${path}</loc>`), `${p}: sitemap`);
  }
  assert.ok(footerHtml(2026).includes('<a href="/about/">About OpenOrbia</a>'));
  assert.ok(footerHtml(2026).includes('<a href="/guides/">All guides</a>'));
  assert.ok(headerHtml(MARK).includes('<a href="/guides/">All guides</a>'));
});

test('About has a Trust section linking every trust page', async () => {
  const { TRUST_PAGES } = await import('../lib/about.js');
  const html = renderAbout();
  assert.ok(html.includes('<h2 id="trust-h">Trust and transparency</h2>'));
  for (const t of TRUST_PAGES) assert.ok(html.includes(`<a class="hub-card" href="${t.href}">`), t.href);
});
