// /try/: in-browser AI demos (lib/try.js, public/assets/try.js, public/vendor/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { renderTry, tryHeaders, TRY_CSP, TRY_PERMISSIONS, MODELS } from '../lib/try.js';
import { CSP, SECURITY_HEADERS } from '../lib/security-headers.js';
import { renderTool, TRY_ON } from '../lib/tool-pages.js';
import { toolBySlug } from '../public/assets/tools.js';
import { STATIC_PATHS } from '../lib/seo.js';

const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root));
const VENDOR = 'public/vendor/transformers-4.3.2/';

test('the vendored Transformers.js and ONNX Runtime files are the exact npm files, under the 25 MiB file limit, with their licenses', () => {
  const sha = { 'transformers.min.js': '8b5a3171f8876bab2b1820a7d65eb87628e3d30bb5ea85b9dd398e76eb34decb', 'ort-wasm-simd-threaded.mjs': 'c57ca56328877353a575e51bbca6f18450027d6c9bf2307a2cb2c41363b4de9f', 'ort-wasm-simd-threaded.wasm': '06ba057753da3847e4c24f02d91ab133455b0817c69a44993a9a53a2146df9e3' };
  for (const [f, h] of Object.entries(sha)) {
    assert.equal(createHash('sha256').update(read(VENDOR + f)).digest('hex'), h, f);
    assert.ok(statSync(new URL(VENDOR + f, root)).size < 25 * 1024 * 1024, `${f} fits Cloudflare Pages`);
  }
  assert.match(read(VENDOR + 'LICENSE-transformers.txt').toString(), /Apache License/);
  assert.match(read(VENDOR + 'LICENSE-onnxruntime-web.txt').toString(), /MIT License/);
  const js = read('public/assets/try.js').toString();
  assert.ok(js.includes("const VENDOR = '/vendor/transformers-4.3.2/';") && js.includes('wasmPaths = { mjs:'), 'the runtime comes from this site, not a CDN');
  assert.ok(!/jsdelivr|unpkg|cdnjs/.test(js));
});

test('the finder model is self-hosted from a pinned commit with known hashes; Whisper is pinned to an exact commit', () => {
  const D = 'public/models/Xenova/all-MiniLM-L6-v2/';
  // file -> SHA-256, as a list of pairs (Gitleaks' generic rule reads a long value right after a word like "tokenizer" as a key)
  const files = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'];
  const hashes = ['7135149f7cffa1a573466c6e4d8423ed73b62fd2332c575bf738a0d033f70df7', 'da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0',
    '9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3', 'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1'];
  const sha = Object.fromEntries(files.map((f, i) => [f, hashes[i]]));
  for (const [f, h] of Object.entries(sha)) {
    assert.equal(createHash('sha256').update(read(D + f)).digest('hex'), h, f);
    assert.ok(statSync(new URL(D + f, root)).size < 25 * 1024 * 1024, f);
  }
  const js = read('public/assets/try.js').toString();
  assert.ok(js.includes("const FIND_REVISION = '751bff37182d3f1213fa05d7196b954e230abad9';") && js.includes("const SPEECH_REVISION = '79fb389fc764e7c395bd330e9531d9d32ada7049';"));
  assert.equal((js.match(/revision: (FIND|SPEECH)_REVISION/g) || []).length, 2, 'both pipelines pass their pinned revision');
  assert.ok(js.includes("m.env.allowLocalModels = true; m.env.allowRemoteModels = false;"), 'the finder never fetches from Hugging Face');
  assert.ok(js.includes('.dispose()'), 'one model in memory at a time');
  assert.ok(js.includes('m.env.remotePathTemplate = `{model}/resolve/${SPEECH_REVISION}/`;'), 'every Hugging Face request names the pinned commit, even the ones Transformers.js 4.3.2 makes without the revision');
  assert.ok(js.includes('navigator.deviceMemory') && js.includes('saveData'), 'warns before a large download on phones, data saver or low memory');
});

test('/try/ only loosens its own policy: WebAssembly, Hugging Face downloads and the microphone', async () => {
  assert.equal(TRY_CSP, CSP.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'").replace("connect-src 'self'", "connect-src 'self' https://huggingface.co https://*.huggingface.co https://hf.co https://*.hf.co"));
  const directive = name => TRY_CSP.split('; ').find(d => d.startsWith(name + ' '));
  assert.equal(directive('script-src'), "script-src 'self' 'wasm-unsafe-eval' https://challenges.cloudflare.com https://static.cloudflareinsights.com", 'Hugging Face never in script-src');
  assert.ok(!TRY_CSP.includes('blob:'), 'no blob: scripts or workers are needed (useWasmCache is off)');
  assert.ok(!CSP.includes('wasm-unsafe-eval') && !CSP.includes('hf.co'), 'the rest of the site is unchanged');
  assert.ok(!/unsafe-eval'(?!.)|'unsafe-eval'/.test(TRY_CSP.replace("'wasm-unsafe-eval'", '')), 'no general eval');
  assert.equal(TRY_PERMISSIONS, SECURITY_HEADERS['permissions-policy'].replace('microphone=()', 'microphone=(self)'));
  const res = await tryHeaders({ request: new Request('https://www.openorbia.com/try/'), next: async () => new Response('ok', { status: 200 }) });
  assert.equal(res.headers.get('content-security-policy'), TRY_CSP);
  assert.equal(res.headers.get('permissions-policy'), TRY_PERMISSIONS);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  const redirect = await tryHeaders({ request: new Request('https://www.openorbia.com/try'), next: async () => new Response('x') });
  assert.equal(redirect.status, 301);
});

test('the page names both models with their licenses and sizes, promises nothing leaves the device, and loads only its module', () => {
  const html = renderTry();
  for (const m of Object.values(MODELS)) assert.ok(html.includes(m.page) && html.includes(m.license) && html.includes(`about ${m.mb} MB`), m.id);
  assert.match(html, /nothing you type, say or upload leaves your device/);
  assert.match(html, /<script type="module" src="\/assets\/try\.js\?v=[0-9a-f]{10}"><\/script>/);
  assert.ok(!/<script>(?!<)/.test(html) && !/ on[a-z]+="/.test(html), 'no inline script or handler');
  assert.ok(STATIC_PATHS.includes('/try/'));
});

test('the Whisper and Transformers.js pages link to their demo, and no other tool page does', () => {
  assert.deepEqual(TRY_ON, { 'transformers-js': 'find', whisper: 'speech' });
  assert.ok(renderTool(toolBySlug('whisper')).includes('href="/try/#speech"'));
  assert.ok(renderTool(toolBySlug('transformers-js')).includes('href="/try/#find"'));
  assert.ok(!renderTool(toolBySlug('ollama')).includes('/try/#'));
});
