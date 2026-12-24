// "Search by meaning" on /tools/ (public/assets/ai-search.js, public/assets/meaning.js, lib/ai-headers.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { TOOLS } from '../public/assets/tools.js';
import { VECTORS } from '../public/assets/tool-vectors.js';
import { MODEL, REVISION, DIM, VENDOR, toolText, textHash, packVector, unpackVector, dot } from '../public/assets/meaning.js';
import { AI_CSP, toolsHeaders } from '../lib/ai-headers.js';
import { CSP } from '../lib/security-headers.js';
import { renderToolsPage } from '../lib/tools-page.js';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
// Tools added or reworded since the last npm run build:vectors are read on the visitor's device: fine for a few, slow for many
const MAX_STALE = 25;

test('the ready-made vectors cover the tools, and only a few are out of date', () => {
  const stale = TOOLS.filter(t => !VECTORS[t.slug] || VECTORS[t.slug][0] !== textHash(toolText(t))).map(t => t.name);
  assert.ok(stale.length <= MAX_STALE, `${stale.length} tools changed since the vectors were built: run npm run build:vectors (${stale.slice(0, 10).join(', ')}…)`);
  const slugs = new Set(TOOLS.map(t => t.slug));
  for (const s of Object.keys(VECTORS)) assert.ok(slugs.has(s), `tool-vectors.js has ${s}, which is no longer listed: run npm run build:vectors`);
});

test('every vector decodes to 384 numbers of length about 1', () => {
  for (const [slug, [hash, b64]] of Object.entries(VECTORS)) {
    assert.match(hash, /^[0-9a-f]{8}$/, slug);
    const v = unpackVector(b64);
    assert.equal(v.length, DIM, slug);
    assert.ok(Math.abs(Math.sqrt(dot(v, v)) - 1) < 0.03, slug);
  }
});

test('packing a vector keeps its ranking, and the text hash is stable', () => {
  const a = Array.from({ length: DIM }, (_, i) => Math.sin(i + 1)); const n = Math.sqrt(dot(a, a)); const v = a.map(x => x / n);
  const back = unpackVector(packVector(v));
  assert.ok(dot(v, back) > 0.995);
  assert.equal(textHash('abc'), textHash('abc'));
  assert.notEqual(textHash('abc'), textHash('abd'));
  assert.equal(textHash(''), '811c9dc5');
});

test('the model is the one on this site, pinned to the same commit as /try/, and Transformers.js is the vendored copy', () => {
  assert.equal(MODEL, 'Xenova/all-MiniLM-L6-v2');
  assert.match(REVISION, /^[0-9a-f]{40}$/);
  assert.ok(read('public/assets/try.js').includes(`'${REVISION}'`), 'same commit as the /try/ finder');
  for (const f of ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']) assert.ok(existsSync(new URL(`public/models/${MODEL}/${f}`, root)), f);
  assert.ok(existsSync(new URL(`public${VENDOR}transformers.min.js`, root)));
  const src = read('public/assets/meaning.js');
  assert.ok(src.includes('allowRemoteModels = false'), 'only from this site');
  assert.ok(src.includes('useWasmCache = false'), 'no blob: scripts');
  assert.doesNotMatch(src + read('public/assets/ai-search.js'), /huggingface|hf\.co|https?:\/\//, 'no outside host');
});

test('/tools/ allows WebAssembly and nothing else beyond the site policy', async () => {
  assert.equal(AI_CSP, CSP.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'"));
  assert.notEqual(AI_CSP, CSP);
  const connect = AI_CSP.split(';').map(s => s.trim()).find(s => s.startsWith('connect-src'));
  assert.equal(connect, CSP.split(';').map(s => s.trim()).find(s => s.startsWith('connect-src')), 'connect-src unchanged');
  assert.doesNotMatch(AI_CSP, /huggingface|hf\.co|blob:/);
  const res = await toolsHeaders({ request: new Request('https://www.openorbia.com/tools/'), next: async () => new Response('<p>ok</p>', { headers: { 'content-type': 'text/html' } }) });
  assert.equal(res.headers.get('content-security-policy'), AI_CSP);
  assert.equal(await res.text(), '<p>ok</p>');
  const missing = await toolsHeaders({ request: new Request('https://www.openorbia.com/tools/x'), next: async () => new Response('no', { status: 404 }) });
  assert.equal(missing.status, 404);
});

test('the page has the toggle, hidden until the script runs, and loads ai-search.js', () => {
  const html = renderToolsPage('');
  assert.match(html, /<div class="ai-bar" id="ai-bar" hidden>/);
  assert.match(html, /<button class="ai-toggle" id="ai-toggle" type="button" aria-pressed="false"/);
  assert.match(html, /<section class="ai-res" id="ai-res"[^>]*hidden>/);
  assert.match(html, /src="\/assets\/ai-search\.js\?v=[0-9a-f]{10}"/);
  assert.ok(read('public/assets/search-suggest.js').includes("ai: '1'"), 'the header search links to it');
});

test('results are written as text, never as markup, and nothing loads until the toggle is on', () => {
  const src = read('public/assets/ai-search.js');
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
  assert.doesNotMatch(src, /^import .*tool-vectors/m, 'the vectors load on first use');
  assert.match(src, /Press again to start/, 'phones are told the size first');
});
