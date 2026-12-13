// GET /api/tools.json (lib/tools-api.js) and its doc page /developers/ (lib/developers.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { toolsApiResponse, toolsApiBody, apiTool, API_VERSION } from '../lib/tools-api.js';
import { developersResponse } from '../lib/developers.js';
import { TOOLS } from '../public/assets/tools.js';
import { factRows, isTested } from '../public/assets/facts.js';
import { SLASH_PAGES, canonicalRedirect } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';
import { llmsTxt } from '../lib/llms.js';
import { footerHtml } from '../lib/footer.js';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the API: JSON, every tool once, versioned, cached, readable from any site, read-only', async () => {
  const res = toolsApiResponse();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.match(res.headers.get('cache-control'), /public, max-age=\d+/);
  const body = await res.json();
  assert.equal(body.version, API_VERSION);
  assert.equal(body.count, TOOLS.length);
  assert.deepEqual(body.tools.map(t => t.slug), TOOLS.map(t => t.slug));
  const fn = file('functions/api/tools.json.js');
  assert.ok(fn.includes('onRequestGet') && !fn.includes('onRequestPost') && !fn.includes('onRequest ='), 'GET and HEAD only');
});

test('every fact is the tool page\'s own value; unknown stays unknown; tested only with a real hand-set date', () => {
  for (const t of TOOLS) {
    const a = apiTool(t), shown = Object.fromEntries(factRows(t.facts).map(r => [r.key, r.value]));
    assert.equal(a.facts.free_tier, shown.freeTier || null, t.slug);
    assert.equal(a.facts.catch, shown.catch || null, t.slug);
    assert.equal(a.facts.your_data, shown.dataLocation || null, t.slug);
    assert.equal(a.facts.card_required, ['yes', 'no'].includes(t.facts.cardRequired) ? t.facts.cardRequired : 'not_confirmed', t.slug);
    assert.equal(a.facts.hands_on_tested !== null, isTested(t.facts), t.slug);
    assert.equal(a.built_by_openorbia_founder, !!t.founder, t.slug);
    assert.equal(a.url, `https://www.openorbia.com/tool/${t.slug}/`);
    for (const u of a.facts.sources) assert.match(u, /^https:\/\//);
  }
  assert.ok(toolsApiBody().tools.some(t => t.facts.card_required === 'not_confirmed'), 'unknown cards are reported as not_confirmed');
});

test('nothing private: no logos paths, no internal fields, no contact details', () => {
  const json = JSON.stringify(toolsApiBody());
  for (const banned of ['featureOnHomepage', '"badge"', '/logos/', '@gmail', 'mailto:', 'firstResult"', 'testedBy"']) assert.ok(!json.includes(banned), banned);
});

test('/developers/: 200, canonical, the endpoint linked, a real sample, in the sitemap, footer and llms.txt', async () => {
  const res = developersResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/developers/">'));
  assert.ok(html.includes('<a href="/api/tools.json">https://www.openorbia.com/api/tools.json</a>'));
  assert.ok(html.includes('&quot;slug&quot;: &quot;ollama&quot;'), 'the sample is a real tool from the API');
  assert.ok(!/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>/.test(html), 'no inline script');
  assert.ok(SLASH_PAGES.test('/developers'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/developers')).headers.get('location'), '/developers/');
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/developers/</loc>'));
  assert.ok(footerHtml(2026).includes('<a href="/developers/">For developers</a>'));
  assert.ok(llmsTxt().includes('https://www.openorbia.com/api/tools.json'));
});

test('the MCP server is built as the founder decided, and the design doc records the decisions', () => {
  assert.ok(existsSync(new URL('../functions/mcp/index.js', import.meta.url)));
  const doc = file('docs/mcp-server-design.md');
  assert.match(doc, /## Founder's decisions \(2026-11-29\)/);
  assert.ok(!doc.includes('not built'));
});
