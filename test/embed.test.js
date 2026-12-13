// The blog widget (lib/embed.js): /embed/<audience>/ may be framed by any site; nothing else may. The list is featurable tools only,
// most GitHub stars first, with no script and no cookie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUDIENCES, EMBED_COUNT, embedTools, renderWidget, renderEmbedIndex, embedResponse, embedHeaders, EMBED_CSP, snippet } from '../lib/embed.js';
import { SECURITY_HEADERS, CSP, SLASH_PAGES, canonicalRedirect } from '../lib/security-headers.js';
import { TOOLS, canFeature } from '../public/assets/tools.js';
import { factRows } from '../public/assets/facts.js';
import { sitemapXml } from '../lib/seo.js';
import { footerHtml } from '../lib/footer.js';

const stars = JSON.parse(readFileSync(new URL('../data/stars.json', import.meta.url), 'utf8')).stars;
const run = async (path, status = 200) => embedHeaders({ request: new Request(`https://www.openorbia.com${path}`), next: async () => new Response('x', { status }) });

test('framing: only the three widget pages drop frame-ancestors none and X-Frame-Options; everything else is unchanged', async () => {
  assert.equal(EMBED_CSP, CSP.replace("frame-ancestors 'none'", 'frame-ancestors *'));
  assert.equal(EMBED_CSP.split('; ').filter(d => !CSP.split('; ').includes(d)).join(), 'frame-ancestors *', 'nothing else relaxed');
  for (const a of AUDIENCES) {
    const redirect = await run(`/embed/${a}`);
    assert.equal(redirect.status, 301, 'the no-slash address redirects; the redirect itself is not framable');
    assert.equal(redirect.headers.get('x-frame-options'), 'DENY');
  }
  for (const a of AUDIENCES) for (const p of [`/embed/${a}/`]) {
    const res = await run(p);
    assert.equal(res.headers.get('content-security-policy'), EMBED_CSP, p);
    assert.equal(res.headers.get('x-frame-options'), null, p);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!['content-security-policy', 'x-frame-options'].includes(k)) assert.equal(res.headers.get(k), v, `${p} ${k}`);
  }
  for (const p of ['/embed/', '/embed/other/', '/embed/job/extra', '/embedjob/']) {
    const res = await run(p);
    assert.equal(res.headers.get('content-security-policy'), CSP, p);
    assert.equal(res.headers.get('x-frame-options'), 'DENY', p);
  }
  const missing = await run('/embed/job/', 404);
  assert.equal(missing.headers.get('x-frame-options'), 'DENY', 'an error page is never framable');
  assert.ok(!SECURITY_HEADERS['content-security-policy'].includes('frame-ancestors *'), 'the site-wide policy still forbids framing');
});

test('the list: featurable tools of that audience only, most GitHub stars first, at most five', () => {
  for (const a of AUDIENCES) {
    const list = embedTools(a);
    assert.ok(list.length > 0 && list.length <= EMBED_COUNT, a);
    for (const t of list) assert.ok(t.category === a && canFeature(t) && !t.founder, `${a} ${t.slug}`);
    const n = t => (Number.isInteger(stars[t.repo]) ? stars[t.repo] : -1);
    for (let i = 1; i < list.length; i++) assert.ok(n(list[i - 1]) >= n(list[i]), `${a}: ${list[i - 1].slug} before ${list[i].slug}`);
    const best = TOOLS.filter(t => t.category === a && canFeature(t)).sort((x, y) => n(y) - n(x))[0];
    assert.equal(list[0], best, `${a}: the most-starred featurable tool comes first`);
  }
  for (const a of AUDIENCES) assert.ok(!embedTools(a).some(t => ['soc-range', 'hexstrike-ai'].includes(t.slug)), a);
});

test('the widget page: facts from the tool data, links in a new tab, no script, noindex, canonical to the Launch List', async () => {
  for (const a of AUDIENCES) {
    const html = renderWidget(a);
    assert.ok(!/<script/i.test(html), `${a}: no script at all`);
    assert.ok(html.includes('<meta name="robots" content="noindex">'));
    assert.ok(html.includes(`<link rel="canonical" href="https://www.openorbia.com/tools/?for=${a}">`));
    for (const t of embedTools(a)) {
      const f = Object.fromEntries(factRows(t.facts).map(r => [r.key, r.value]));
      assert.ok(html.includes(`<a href="https://www.openorbia.com/tool/${t.slug}/" target="_blank" rel="noopener">`), t.slug);
      assert.ok(html.includes(String(f.freeTier || 'Not confirmed').replace(/&/g, '&amp;').replace(/</g, '&lt;')), `${t.slug} free tier`);
    }
    const res = embedResponse({ params: { audience: a } });
    assert.equal(res.status, 200);
  }
  assert.equal(embedResponse({ params: { audience: 'nope' } }).status, 404);
});

test('/embed/: the snippet for each audience with a plain link next to the iframe, copyable, in the sitemap and footer', () => {
  const html = renderEmbedIndex();
  for (const a of AUDIENCES) {
    const s = snippet(a);
    assert.ok(s.startsWith(`<iframe src="https://www.openorbia.com/embed/${a}/" title="Free AI tools for `) && s.includes('loading="lazy"'));
    assert.ok(s.includes(`<p><a href="https://www.openorbia.com/tools/?for=${a}">`), 'a real link for the host page, outside the iframe');
    assert.ok(html.includes(`data-copy="${s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')}"`), `${a} copy button`);
  }
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/embed/">'));
  assert.ok(SLASH_PAGES.test('/embed') && SLASH_PAGES.test('/embed/job'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/embed/job')).headers.get('location'), '/embed/job/');
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/embed/</loc>'));
  assert.ok(!sitemapXml().includes('/embed/job/'), 'the widget pages are noindex and stay out');
  assert.ok(footerHtml(2026).includes('<a href="/embed/">Embed on your blog</a>'));
});
