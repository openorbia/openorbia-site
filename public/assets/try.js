// /try/ (lib/try.js): two demos that run open models on the visitor's device with Transformers.js, served from /vendor/.
// Nothing is downloaded until a button is pressed, and no text, audio or result is sent anywhere.

import { TOOLS } from './tools.js?v=ad577a16ec';

const VENDOR = '/vendor/transformers-4.3.2/';
// The tool finder's model is served from this site (public/models/, files from the pinned commit below); Whisper is too big for
// Cloudflare Pages' 25 MiB file limit, so it comes from Hugging Face, pinned to an exact commit so a changed upstream repository
// can't change what visitors download. ONNX weights are data only: they can't run code.
const FIND_MODEL = 'Xenova/all-MiniLM-L6-v2';
const FIND_REVISION = '751bff37182d3f1213fa05d7196b954e230abad9';
const SPEECH_MODEL = 'Xenova/whisper-tiny.en';
const SPEECH_REVISION = '79fb389fc764e7c395bd330e9531d9d32ada7049';
const MB = { find: 23, speech: 41 };
const MAX_SECONDS = 120;
const $ = id => document.getElementById(id);

let lib = null;
// Transformers.js, set up to use the ONNX Runtime files on this site (the plain CPU build) instead of a CDN
async function transformers() {
  if (lib) return lib;
  const m = await import(`${VENDOR}transformers.min.js`);
  m.env.localModelPath = '/models/';
  m.env.useWasmCache = false;   // no blob: script URLs, so the policy needs no blob: in script-src or worker-src
  m.env.backends.onnx.wasm.wasmPaths = { mjs: `${VENDOR}ort-wasm-simd-threaded.mjs`, wasm: `${VENDOR}ort-wasm-simd-threaded.wasm` };
  lib = m;
  return m;
}

// Models load one at a time, and only one is kept in memory: opening one demo frees the other's model (dispose()), so a phone
// never holds both. The browser cache keeps the downloaded files, so switching back costs no download.
let chain = Promise.resolve();
const loaded = { find: null, speech: null };
function loadModel(which, make) {
  const run = chain.then(async () => {
    if (loaded[which]) return loaded[which];
    const other = which === 'find' ? 'speech' : 'find';
    if (loaded[other]) { try { await loaded[other].dispose(); } catch { /* already gone */ } loaded[other] = null; if (other === 'find') index = null; }
    loaded[which] = await make(await transformers());
    return loaded[which];
  });
  chain = run.catch(() => {});
  return run;
}

// Before a first download on a phone, a data-saver connection or a low-memory device, say how big it is and wait for a second press
const asked = new Set();
function needsOk(which, p) {
  if (asked.has(which) || loaded[which]) return false;
  const c = navigator.connection || {};
  const small = window.matchMedia('(max-width: 700px)').matches || c.saveData || /(^|-)2g$|^3g$/.test(c.effectiveType || '') || c.type === 'cellular';
  const lowMem = navigator.deviceMemory && navigator.deviceMemory < 2;
  if (!small && !lowMem) return false;
  asked.add(which);
  p.show(`This downloads about ${MB[which]} MB once${lowMem ? ', and your device has little memory, so it may be slow or close the tab' : ''}. On mobile data? Use Wi-Fi if you can. Press again to start.`, 0);
  return true;
}

// A progress bar fed by Transformers.js's download events: bytes across all of a model's files
function progress(prefix) {
  const box = $(`${prefix}-progress`), bar = $(`${prefix}-bar`), status = $(`${prefix}-status`);
  const files = new Map();
  return {
    show(text, pct = null) { box.hidden = false; box.classList.remove('busy'); status.textContent = text; if (pct != null) bar.style.width = `${Math.max(2, Math.min(100, pct))}%`; },
    busy(text) { box.hidden = false; box.classList.add('busy'); status.textContent = text; },
    hide() { box.hidden = true; box.classList.remove('busy'); },
    onDownload: e => {
      if (e.status !== 'progress' && e.status !== 'done') return;
      const f = files.get(e.file) || { loaded: 0, total: 0 };
      if (e.status === 'progress') { f.loaded = e.loaded; f.total = e.total; } else f.loaded = f.total;
      files.set(e.file, f);
      let loaded = 0, total = 0;
      for (const v of files.values()) { loaded += v.loaded; total += v.total; }
      if (total) {
        box.hidden = false; box.classList.remove('busy');
        bar.style.width = `${Math.max(2, (loaded / total) * 100)}%`;
        status.textContent = `Downloading the model, once: ${(loaded / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB`;
      }
    },
  };
}
const failed = (p, e) => p.show(`It didn't work in this browser: ${e && e.message ? e.message : e}. Try a current Chrome, Edge, Firefox or Safari.`, 100);

// ---- Find a tool by describing your task ----

const findP = progress('find');
let embedder = null, index = null;
const toolText = t => `${t.name}. ${t.description} ${t.facts.task || ''}`.trim();

async function ensureIndex() {
  if (index && loaded.find) return;
  findP.show('Getting the model ready…', 2);
  embedder = await loadModel('find', m => {
    m.env.allowLocalModels = true; m.env.allowRemoteModels = false;   // only from this site
    return m.pipeline('feature-extraction', FIND_MODEL, { device: 'wasm', dtype: 'q8', revision: FIND_REVISION, progress_callback: findP.onDownload });
  });
  const vectors = [];
  const BATCH = 24;
  for (let i = 0; i < TOOLS.length; i += BATCH) {
    findP.show(`Reading the ${TOOLS.length} tools on the list: ${Math.min(i + BATCH, TOOLS.length)} done`, ((i + BATCH) / TOOLS.length) * 100);
    const out = await embedder(TOOLS.slice(i, i + BATCH).map(toolText), { pooling: 'mean', normalize: true });
    vectors.push(...out.tolist());
  }
  index = vectors;
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function showResults(ranked) {
  const list = $('find-results');
  list.replaceChildren(...ranked.map(({ tool, score }) => {
    const li = el('li', 'try-hit');
    const a = el('a', 'try-hit-name', tool.name);
    a.href = `/tool/${tool.slug}/`;
    const head = el('div', 'try-hit-head');
    head.append(a, el('span', 'try-match', `${Math.round(score * 100)}% match`));
    li.append(head, el('p', 'try-hit-d', tool.description));
    if (tool.facts.freeTier) li.append(el('p', 'try-hit-f', `Free: ${tool.facts.freeTier}`));
    return li;
  }));
}

async function find(q) {
  const go = $('find-go');
  if (needsOk('find', findP)) return;
  go.disabled = true;
  try {
    await ensureIndex();
    findP.show('Comparing…', 100);
    const [v] = (await embedder([q], { pooling: 'mean', normalize: true })).tolist();
    const ranked = TOOLS.map((tool, i) => ({ tool, score: dot(v, index[i]) })).filter(r => !r.tool.founder).sort((a, b) => b.score - a.score).slice(0, 5);
    showResults(ranked);
    findP.hide();
  } catch (e) { failed(findP, e); } finally { go.disabled = false; }
}

$('find-form').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('find-q').value.trim();
  if (q) find(q.slice(0, 200));
});
for (const b of document.querySelectorAll('[data-eg]')) b.addEventListener('click', () => { $('find-q').value = b.dataset.eg; find(b.dataset.eg); });

// ---- Speech to text ----

const speechP = progress('speech');

// any audio or video file the browser can decode -> mono 16 kHz samples, at most MAX_SECONDS
async function toSamples(blob) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    const n = Math.min(audio.length, MAX_SECONDS * 16000);
    const out = new Float32Array(n);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const d = audio.getChannelData(c);
      for (let i = 0; i < n; i++) out[i] += d[i] / audio.numberOfChannels;
    }
    return out;
  } finally { ctx.close(); }
}

let pending = null;
async function transcribe(blob) {
  if (needsOk('speech', speechP)) { pending = blob; $('speech-go').hidden = false; return; }
  const rec = $('rec'), file = $('speech-file');
  rec.disabled = file.disabled = true;
  $('speech-out').hidden = true;
  try {
    speechP.show('Reading the audio…', 2);
    const samples = await toSamples(blob);
    const asr = await loadModel('speech', m => {
      m.env.allowLocalModels = false; m.env.allowRemoteModels = true;   // from Hugging Face, at the pinned commit
      // The commit is written into the address template as well as passed as revision: Transformers.js 4.3.2 reads some files
      // (for its file list and the progress sizes) without the revision, which would otherwise mean "main". This way every request
      // to Hugging Face names the pinned commit (test/try.test.js).
      m.env.remotePathTemplate = `{model}/resolve/${SPEECH_REVISION}/`;
      speechP.busy(`Downloading Whisper, about ${MB.speech} MB, once…`);
      return m.pipeline('automatic-speech-recognition', SPEECH_MODEL, { device: 'wasm', dtype: 'q8', revision: SPEECH_REVISION, progress_callback: speechP.onDownload });
    });
    speechP.show(`Transcribing ${Math.round(samples.length / 16000)} seconds of audio on your device…`, 100);
    const out = await asr(samples, { chunk_length_s: 30, stride_length_s: 5 });
    const text = String(out.text || '').trim();
    $('speech-text').textContent = text || '(No speech found.)';
    $('speech-copy').dataset.text = text;
    $('speech-out').hidden = false;
    speechP.hide();
  } catch (e) { failed(speechP, e); } finally { rec.disabled = file.disabled = false; }
}

$('speech-go').addEventListener('click', () => { $('speech-go').hidden = true; if (pending) { const b = pending; pending = null; transcribe(b); } });
$('speech-file').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) transcribe(f); e.target.value = ''; });

let recorder = null;
$('rec').addEventListener('click', async () => {
  const btn = $('rec');
  if (recorder) { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      for (const t of stream.getTracks()) t.stop();
      recorder = null;
      btn.textContent = '● Record';
      btn.setAttribute('aria-pressed', 'false');
      transcribe(new Blob(chunks, { type: chunks[0] ? chunks[0].type : 'audio/webm' }));
    };
    recorder.start();
    btn.textContent = '■ Stop and transcribe';
    btn.setAttribute('aria-pressed', 'true');
    setTimeout(() => { if (recorder) recorder.stop(); }, MAX_SECONDS * 1000);
  } catch (e) { speechP.show('The microphone is not available here. You can choose an audio file instead.', 100); }
});

$('speech-copy').addEventListener('click', async e => {
  try { await navigator.clipboard.writeText(e.currentTarget.dataset.text || ''); e.currentTarget.textContent = 'Copied'; } catch { /* the text can still be selected */ }
});
