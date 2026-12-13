// /alternatives/<paid-tool>/ (lib/alternatives.js): free tools for the same job as a paid product, built only from tools.js facts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALTERNATIVES, ALTERNATIVE_PATHS, alternativeIsValid, alternativeResponse, altRows, renderAlternative, altJsonLd } from '../lib/alternatives.js';
import { renderTool } from '../lib/tool-pages.js';
import { factRows } from '../public/assets/facts.js';
import { TOOLS } from '../public/assets/tools.js';
import { SLASH_PAGES, canonicalRedirect } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';

const jsonLdOf = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const escHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

test('every page lists at least two real tools that share its job, never a founder tool or one kept off the homepage', () => {
  assert.ok(ALTERNATIVES.length >= 3);
  for (const a of ALTERNATIVES) assert.ok(alternativeIsValid(a), a.slug);
  assert.equal(new Set(ALTERNATIVES.map(a => a.slug)).size, ALTERNATIVES.length);
  // a paid product with nothing honest to list has no page
  for (const missing of ['grammarly', 'notion-ai']) assert.ok(!ALTERNATIVES.some(a => a.slug === missing), missing);
});

test('every fact shown is the value on the tool page; nothing is claimed about the paid product', () => {
  for (const a of ALTERNATIVES) {
    const html = renderAlternative(a);
    for (const t of a.tools) {
      const shown = Object.fromEntries(factRows(t.facts).map(r => [r.label, r.value]));
      for (const [label, value] of altRows(t)) {
        assert.equal(value, shown[label] ?? 'Not confirmed', `${a.slug} ${t.slug} ${label}`);
        assert.ok(html.includes(escHtml(value)), `${a.slug} ${t.slug} ${label} on the page`);
      }
      for (const u of (t.facts.sources || []).filter(u => u.startsWith('https://'))) assert.ok(html.includes(`href="${escHtml(u)}"`), `${t.slug} source ${u}`);
      assert.ok(html.includes(`href="/tool/${t.slug}/"`));
    }
    assert.ok(html.includes(`We haven't checked ${escHtml(a.paid)}'s own pricing or features`), a.slug);
    // no price, plan or claim about the paid product: its name appears only in the title, heading, breadcrumb and that note
    assert.ok(!/\$\d/.test(html.slice(html.indexOf('<main'))), `${a.slug}: no prices`);
  }
});

test('the page: 200, canonical, ItemList JSON-LD in page order, unknown slugs 404 with noindex', async () => {
  for (const a of ALTERNATIVES) {
    const res = alternativeResponse({ params: { slug: a.slug } });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes(`<link rel="canonical" href="https://www.openorbia.com/alternatives/${a.slug}/">`));
    assert.ok(html.includes(`<title>Free alternatives to ${escHtml(a.paid)}, checked | OpenOrbia</title>`));
    const list = jsonLdOf(html)['@graph'].find(n => n['@type'] === 'ItemList');
    assert.deepEqual(list.itemListElement.map(i => i.url), a.tools.map(t => `https://www.openorbia.com/tool/${t.slug}/`));
    assert.equal(list.numberOfItems, a.tools.length);
    assert.deepEqual(altJsonLd(a), jsonLdOf(html));
    const desc = html.match(/<meta name="description" content="([^"]*)"/)[1];
    assert.ok(desc.length < 160, `${a.slug}: description ${desc.length}`);
  }
  const missing = alternativeResponse({ params: { slug: 'grammarly' } });
  assert.equal(missing.status, 404);
  assert.ok((await missing.text()).includes('<meta name="robots" content="noindex">'));
});

test('routing: trailing-slash redirect, in the sitemap, and linked from each listed tool\'s page', () => {
  const xml = sitemapXml();
  for (const p of ALTERNATIVE_PATHS) {
    assert.ok(SLASH_PAGES.test(p.slice(0, -1)), p);
    assert.equal(canonicalRedirect(new Request(`https://www.openorbia.com${p.slice(0, -1)}`)).headers.get('location'), p);
    assert.ok(xml.includes(`<loc>https://www.openorbia.com${p}</loc>`), p);
  }
  for (const a of ALTERNATIVES) for (const t of a.tools) {
    assert.ok(renderTool(t).includes(`<a href="/alternatives/${a.slug}/">Free alternatives to ${escHtml(a.paid)}</a>`), `${t.slug} links ${a.slug}`);
  }
  const unlisted = TOOLS.find(t => !ALTERNATIVES.some(a => a.slugs.includes(t.slug)));
  assert.ok(!renderTool(unlisted).includes('Listed in:'), 'no empty line on other tool pages');
});
