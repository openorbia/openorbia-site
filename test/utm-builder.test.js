// /tools/utm-builder/ (lib/utm-builder.js, public/assets/utm-builder.js): a campaign-link builder that runs in the browser and sends
// nothing. The parameter names and the advice come from Google Analytics Help (GA_DOC).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { renderUtmBuilder, utmBuilderResponse, FIELDS, GA_DOC, PATH } from '../lib/utm-builder.js';
import { SLASH_PAGES, canonicalRedirect } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';
import { asset } from '../lib/asset-versions.js';
import { footerHtml } from '../lib/footer.js';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const script = file('public/assets/utm-builder.js');

// the browser script in a sandbox with no page: only its builder, exposed for tests
const { buildUtmUrl } = (() => { const window = {}; vm.runInNewContext(script, { window, document: { getElementById: () => null }, URL, String }); const b = window.openorbiaUtm.buildUtmUrl; return { buildUtmUrl: (...a) => JSON.parse(JSON.stringify(b(...a))) }; })();   // plain objects, not the sandbox's
const base = { utm_source: 'newsletter4', utm_medium: 'email', utm_campaign: 'spring_sale' };

test('builds the link with source, medium and campaign, in that order, and the optional ones when filled', () => {
  assert.deepEqual(buildUtmUrl('https://example.com/', base), { ok: true, url: 'https://example.com/?utm_source=newsletter4&utm_medium=email&utm_campaign=spring_sale' });
  const all = buildUtmUrl('https://example.com/', { ...base, utm_id: 'abc', utm_term: 'free ai', utm_content: 'toplink' });
  assert.equal(all.url, 'https://example.com/?utm_source=newsletter4&utm_medium=email&utm_campaign=spring_sale&utm_id=abc&utm_term=free+ai&utm_content=toplink');
});

test('keeps the page\'s own query and #fragment, replaces old utm_ values, trims spaces, keeps the case as typed', () => {
  const out = buildUtmUrl('  https://example.com/p?ref=1&utm_source=old&utm_term=x#pricing ', { ...base, utm_source: ' Google ' });
  assert.equal(out.url, 'https://example.com/p?ref=1&utm_source=Google&utm_medium=email&utm_campaign=spring_sale#pricing');
  assert.equal(new URL(out.url).searchParams.get('utm_term'), null, 'an empty field removes the old value');
});

test('encodes what needs encoding, so a value cannot break the link', () => {
  const out = buildUtmUrl('https://example.com/', { ...base, utm_campaign: 'a&b=c#d' });
  assert.equal(new URL(out.url).searchParams.get('utm_campaign'), 'a&b=c#d');
  assert.equal(new URL(out.url).hash, '');
});

test('refuses what is not a web page, and says which required fields are missing', () => {
  for (const page of ['', 'example.com', 'javascript:alert(1)', 'data:text/html,hi', 'ftp://example.com/', 'mailto:a@example.com']) {
    assert.equal(buildUtmUrl(page, base).ok, false, page);
  }
  assert.deepEqual(buildUtmUrl('https://example.com/', { utm_source: 'x' }), { ok: false, error: 'Fill in medium, campaign.' });
  assert.equal(buildUtmUrl('http://example.com/', base).ok, true, 'http is allowed');
});

test('no server fetch and nothing sent: the script never calls fetch, XHR, beacons or storage, and has no inline script', () => {
  for (const banned of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'sessionStorage', 'document.cookie', 'eval(', 'new Function', 'innerHTML']) {
    assert.ok(!script.includes(banned), banned);
  }
  const html = renderUtmBuilder();
  assert.ok(html.includes(`<script src="${asset('utm-builder.js')}" defer></script>`));
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html.replace(/<script type="application\/ld\+json">/g, '')), 'no inline script');
  assert.ok(!existsSync(new URL('../functions/api/utm', import.meta.url)), 'no API route');
});

test('the page: 200, canonical, every field labelled and described, the Google source linked, the result announced', async () => {
  const res = utmBuilderResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes(`<link rel="canonical" href="https://www.openorbia.com${PATH}">`));
  assert.ok(html.includes('<label for="utm-url">') && html.includes('id="utm-url" name="url" required'));
  for (const f of FIELDS) {
    assert.ok(html.includes(`<label for="${f.name}">`) && html.includes(`id="${f.name}" name="${f.name}"`), f.name);
    assert.ok(html.includes(`aria-describedby="${f.name}-hint"`) && html.includes(`id="${f.name}-hint"`), f.name);
    assert.equal(html.includes(`name="${f.name}" required`), f.required, f.name);
    assert.ok(script.includes(`'${f.name}'`), `${f.name} is built by the script`);
  }
  assert.deepEqual(FIELDS.filter(f => f.required).map(f => f.name), ['utm_source', 'utm_medium', 'utm_campaign'], 'what Google says to always set');
  assert.ok(html.includes(`href="${GA_DOC}"`));
  assert.ok(html.includes('id="utm-result" role="status" aria-live="polite"'));
  assert.ok(html.includes('data-copy="" data-copied="Copied" disabled'), 'the shared copy button, off until there is a link');
  assert.ok(html.includes('case sensitive'));
});

test('routing: trailing-slash redirect, in the sitemap, linked from the makers page and the footer, fits 320px', async () => {
  assert.ok(SLASH_PAGES.test('/tools/utm-builder'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/tools/utm-builder')).headers.get('location'), PATH);
  assert.ok(sitemapXml().includes(`<loc>https://www.openorbia.com${PATH}</loc>`));
  const { renderMakers } = await import('../lib/makers.js');
  assert.ok(renderMakers().includes(`<a href="${PATH}">UTM link builder</a>`));
  assert.ok(footerHtml(2026).includes(`<a href="${PATH}">UTM link builder</a>`));
  const css = file('public/assets/launch.css');
  assert.ok(css.includes('.utm{display:grid;gap:24px;grid-template-columns:minmax(0,1fr);') && css.includes('overflow-wrap:anywhere'), 'one column on phones; a long link wraps');
});
