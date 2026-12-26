// /state-of-free-ai/ (lib/state-of-free-ai.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stateOf, changesSince, chartSvg, embedSnippet, renderState, chartResponse, CHARTS, STATE_PATH } from '../lib/state-of-free-ai.js';
import { TOOLS } from '../public/assets/tools.js';
import { STATIC_PATHS } from '../lib/seo.js';
import { renderIndex, VERSION } from '../lib/free-ai-index.js';

test('every chart counts every tool exactly once', () => {
  const s = stateOf();
  assert.equal(s.total, TOOLS.length);
  for (const k of CHARTS) assert.equal(s.charts[k].groups.reduce((a, g) => a + g.n, 0), TOOLS.length, k);
});

test('the counts come from the facts', () => {
  const s = stateOf();
  const n = (k, label) => s.charts[k].groups.find(g => g.label === label)?.n || 0;
  assert.equal(n('paid', 'Needs a paid service to work'), TOOLS.filter(t => t.facts.paidDeps?.level === 'required').length);
  assert.equal(n('local', 'Works with a local AI model'), TOOLS.filter(t => t.localAI).length);
  assert.equal(n('card', 'Card required'), TOOLS.filter(t => t.facts.cardRequired === 'yes').length);
  assert.equal(n('license', 'MIT'), TOOLS.filter(t => /^MIT\b/.test(t.license)).length);
  const h = changesSince();
  assert.ok(h.licenses.some(l => l.slug === 'void' && l.to === 'MIT'), 'the Void license change is in the history');
});

test('each chart is a self-contained SVG with the source and version drawn in, and text escaped', () => {
  for (const k of CHARTS) {
    const svg = chartSvg(k);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /role="img" aria-label="[^"]+"/);
    assert.ok(svg.includes(`Source: OpenOrbia, State of Free AI (version ${VERSION})`), k);
    assert.doesNotMatch(svg, /<script|href=|xlink|@import|url\(/i, 'loads nothing and runs nothing');
  }
  const fake = { total: 1, charts: { x: { title: '<b>&', groups: [{ label: '<script>', n: 1 }] } } };
  const svg = chartSvg('x', fake, '2026-12-24');
  assert.ok(!svg.includes('<script>') && svg.includes('&lt;script&gt;') && svg.includes('&lt;b&gt;&amp;'));
  assert.equal(chartSvg('nope'), null);
});

test('the embed code links back to the page with a plain link', () => {
  const e = embedSnippet('paid');
  assert.match(e, /^<a href="https:\/\/www\.openorbia\.com\/state-of-free-ai\/"><img src="https:\/\/www\.openorbia\.com\/state-of-free-ai\/paid\.svg"/);
  assert.doesNotMatch(e, /nofollow|iframe|<script/);
  assert.match(e, /<p>Source: <a href="https:\/\/www\.openorbia\.com\/state-of-free-ai\/">State of Free AI<\/a>, OpenOrbia \(version /);
});

test('the page has the findings, a table per chart, the method and the citation, and is in the sitemap', () => {
  const html = renderState();
  assert.match(html, /<h1>State of <em>Free AI<\/em><\/h1>/);
  assert.equal((html.match(/<figure class="sf-chart"/g) || []).length, CHARTS.length);
  assert.equal((html.match(/<table class="sf-table">/g) || []).length, CHARTS.length);
  assert.match(html, /not a random sample of all AI products/);
  assert.match(html, /Nobody can pay to change these numbers/);
  assert.ok(html.includes(`State of Free AI. Free AI Index, version ${VERSION}. https://www.openorbia.com/state-of-free-ai/`));
  assert.match(html, /"@type":"Dataset"/);
  assert.ok(STATIC_PATHS.includes(STATE_PATH));
  assert.ok(renderIndex().includes('href="/state-of-free-ai/"'), 'linked from the Free AI Index');
});

test('chart images are served as SVG; anything else is a 404', async () => {
  const ok = chartResponse({ params: { chart: 'paid.svg' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  for (const chart of ['paid', 'nope.svg', '../x.svg', '']) assert.equal(chartResponse({ params: { chart } }).status, 404, chart);
});

test('the Dataset markup names its license (Search Console: Missing field "license")', async () => {
  const { renderState } = await import('../lib/state-of-free-ai.js');
  const html = renderState();
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1])).flat();
  const ds = ld.find(x => x['@type'] === 'Dataset');
  assert.equal(ds.license, 'https://creativecommons.org/licenses/by/4.0/');
  assert.ok(html.includes('CC BY 4.0'));
});
