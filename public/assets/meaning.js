/* Search by meaning, shared by the browser (public/assets/ai-search.js on /tools/) and the build (scripts/build-vectors.mjs).
   all-MiniLM-L6-v2 turns a text into 384 numbers that sit close together when two texts mean the same thing. Every tool's vector is
   worked out ahead of time (public/assets/tool-vectors.js), so a visitor's device only has to read their own search. The model and
   Transformers.js are served from this site (public/models/, public/vendor/), pinned to exact versions: nothing is sent anywhere.
   A tool whose text changed after the vectors were built, or that was added since, is read on the device instead (textHash says which). */

export const MODEL = 'Xenova/all-MiniLM-L6-v2';
export const REVISION = '751bff37182d3f1213fa05d7196b954e230abad9';
export const DIM = 384;
export const VENDOR = '/vendor/transformers-4.3.2/';
export const MB = 23;

// What a tool "means": its name, its one-line description and the task it does, as on /try/
export const toolText = t => `${t.name}. ${t.description} ${(t.facts && t.facts.task) || ''}`.trim();

// FNV-1a, 32 bits, as 8 hex characters: enough to notice that a tool's text changed
export function textHash(s) {
  let h = 0x811c9dc5;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// A normalized vector <-> 384 signed bytes in base64 (each number times 127, rounded): a quarter of the size, the same ranking
export function packVector(v) {
  const b = new Int8Array(DIM);
  for (let i = 0; i < DIM; i++) b[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127)));
  let s = '';
  for (const x of new Uint8Array(b.buffer)) s += String.fromCharCode(x);
  return btoa(s);
}
export function unpackVector(b64) {
  const raw = atob(b64);
  const out = new Float32Array(DIM);
  for (let i = 0; i < DIM; i++) { const x = raw.charCodeAt(i); out[i] = (x > 127 ? x - 256 : x) / 127; }
  return out;
}

export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// Transformers.js set up to load the model from this site only, with the plain CPU build of ONNX Runtime from /vendor/
let pipe = null;
export function loadEmbedder(onDownload) {
  if (!pipe) {
    pipe = (async () => {
      const m = await import(`${VENDOR}transformers.min.js`);
      m.env.localModelPath = '/models/';
      m.env.allowLocalModels = true;
      m.env.allowRemoteModels = false;
      m.env.useWasmCache = false;   // no blob: script URLs, so the policy needs no blob: in script-src or worker-src
      m.env.backends.onnx.wasm.wasmPaths = { mjs: `${VENDOR}ort-wasm-simd-threaded.mjs`, wasm: `${VENDOR}ort-wasm-simd-threaded.wasm` };
      return m.pipeline('feature-extraction', MODEL, { device: 'wasm', dtype: 'q8', revision: REVISION, progress_callback: onDownload });
    })();
    pipe.catch(() => { pipe = null; });
  }
  return pipe;
}

// texts -> normalized vectors (arrays of numbers)
export async function embed(embedder, texts) {
  const out = await embedder(texts, { pooling: 'mean', normalize: true });
  return out.tolist();
}
