// /try/: "Try it in your browser" (founder's request, 2026-12-24). Two demos that run open AI models on the visitor's own device,
// with Transformers.js (the tool on /tool/transformers-js/) and ONNX Runtime Web, both served from this site (public/vendor/):
//
// - Find a tool by describing your task: all-MiniLM-L6-v2 turns the task and every Launch List tool into meaning vectors and ranks
//   the tools by how close they are. Nothing is sent anywhere; the list is the one on /tools/.
// - Speech to text: Whisper tiny (English), the model on /tool/whisper/, transcribes a recording or a file on the device.
//
// Nothing downloads until the visitor presses a button. The finder's model is served from this site (public/models/, from a pinned
// commit, checked by SHA-256 in test/try.test.js); Whisper (too big for a 25 MiB Pages file) comes from Hugging Face, pinned to an
// exact commit in public/assets/try.js. No text, audio or result leaves the device. Only /try/ allows WebAssembly
// ('wasm-unsafe-eval' in script-src, which has no other source but 'self'), fetching from Hugging Face (connect-src only), and the
// microphone (asked for only when the visitor presses Record); tryHeaders below sets that on /try/ only.

import { esc } from './html.js';
import { layout } from './layout.js';
import { CSP, onRequest as securityHeaders } from './security-headers.js';

export const MODELS = {
  find: { id: 'Xenova/all-MiniLM-L6-v2', mb: 23, license: 'Apache-2.0', page: 'https://huggingface.co/Xenova/all-MiniLM-L6-v2' },
  speech: { id: 'Xenova/whisper-tiny.en', mb: 41, license: 'Apache-2.0', page: 'https://huggingface.co/Xenova/whisper-tiny.en' },
};
// Hugging Face is in connect-src only (fetching the Whisper files), never in script-src
// every regional and Xet edge Hugging Face redirects downloads to is under hf.co or huggingface.co (CSP's *. matches any depth)
export const HF_HOSTS = ['https://huggingface.co', 'https://*.huggingface.co', 'https://hf.co', 'https://*.hf.co'];

export const TRY_CSP = CSP
  .replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'")
  .replace("connect-src 'self'", `connect-src 'self' ${HF_HOSTS.join(' ')}`);
export const TRY_PERMISSIONS = 'camera=(), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()';

export async function tryHeaders(ctx) {
  const res = await securityHeaders(ctx);
  if (res.status !== 200) return res;
  const out = new Response(res.body, res);
  out.headers.set('content-security-policy', TRY_CSP);
  out.headers.set('permissions-policy', TRY_PERMISSIONS);
  return out;
}

const model = m => `<a href="${esc(m.page)}" target="_blank" rel="noopener">${esc(m.id.split('/')[1])}</a> (${esc(m.license)}, about ${m.mb} MB, downloaded once)`;

export function renderTry() {
  const body = `<section class="lboard-hero cat-hero try-hero">
  <span class="badge"><i></i>Runs on your device</span>
  <h1>Try AI <em>in your browser</em>.</h1>
  <p>Real open-source AI models, running on your own computer or phone. No account, no install, and nothing you type, say or upload leaves your device.</p>
  <p class="cat-how">Nothing downloads until you press a button: the tool finder's model (about ${MODELS.find.mb} MB) comes from openorbia.com, and Whisper (about ${MODELS.speech.mb} MB) from Hugging Face, each pinned to an exact version. Your browser keeps them for next time. It runs on your processor, so the first run takes a little while on older devices.</p>
</section>

<section class="about try-demo" id="find" aria-labelledby="find-h">
  <div class="try-head"><span class="try-orb" aria-hidden="true"></span><div>
    <h2 id="find-h">Find a free tool by describing your task</h2>
    <p class="try-sub">Not keyword search: the model compares what your words <i>mean</i> with every tool on the list.</p>
  </div></div>
  <form class="try-form" id="find-form">
    <label class="sr" for="find-q">Describe what you need</label>
    <input id="find-q" name="q" type="text" maxlength="200" autocomplete="off" placeholder="e.g. turn my meeting recordings into notes, privately" required>
    <button class="btn pri" type="submit" id="find-go">Find tools</button>
  </form>
  <p class="try-eg">Try: <button type="button" class="try-chip" data-eg="clean up a noisy podcast recording">clean up a noisy podcast recording</button> <button type="button" class="try-chip" data-eg="test my chatbot for prompt injection">test my chatbot for prompt injection</button> <button type="button" class="try-chip" data-eg="tailor my resume to a job post">tailor my resume to a job post</button></p>
  <div class="try-progress" id="find-progress" hidden><div class="try-bar"><i id="find-bar"></i></div><p id="find-status" role="status" aria-live="polite"></p></div>
  <ol class="try-results" id="find-results" aria-live="polite"></ol>
  <p class="try-fine">Model: ${model(MODELS.find)}, run with <a href="/tool/transformers-js/">Transformers.js</a>. Matches are by meaning only: check each tool's facts before you rely on it.</p>
</section>

<section class="about try-demo" id="speech" aria-labelledby="speech-h">
  <div class="try-head"><span class="try-orb try-orb-b" aria-hidden="true"></span><div>
    <h2 id="speech-h">Speech to text with Whisper</h2>
    <p class="try-sub">OpenAI's open <a href="/tool/whisper/">Whisper</a> model (tiny, English), transcribing on your device.</p>
  </div></div>
  <div class="try-form try-audio">
    <button class="btn pri" type="button" id="rec" aria-pressed="false">● Record</button>
    <label class="btn ghost try-file">Choose an audio file<input id="speech-file" type="file" accept="audio/*,video/*"></label>
  </div>
  <p class="try-eg">Up to the first 2 minutes are transcribed. Recording asks for your microphone; the sound stays on this page.</p>
  <div class="try-progress" id="speech-progress" hidden><div class="try-bar"><i id="speech-bar"></i></div><p id="speech-status" role="status" aria-live="polite"></p></div>
  <p><button class="btn ghost" type="button" id="speech-go" hidden>Download and transcribe</button></p>
  <div class="try-out" id="speech-out" hidden><p id="speech-text"></p><button class="copy" type="button" id="speech-copy">Copy</button></div>
  <p class="try-fine">Model: ${model(MODELS.speech)}, run with <a href="/tool/transformers-js/">Transformers.js</a>. Tiny is the smallest Whisper: fast, but less accurate than the larger models you can run with <a href="/tool/whisper/">Whisper</a> or <a href="/tool/buzz/">Buzz</a> on your computer.</p>
</section>

<section class="about cat-more" aria-labelledby="try-how-h">
  <h2 id="try-how-h">How this works</h2>
  <ul class="mk-list">
    <li><b>On your device.</b> The code (Transformers.js and ONNX Runtime Web) and the tool finder's model are served from openorbia.com; Whisper's model comes from Hugging Face, pinned to an exact version. Your text, audio and results are never sent anywhere.</li>
    <li><b>Downloaded once.</b> Nothing is downloaded until you press a button. Your browser keeps the model, so the next run starts at once.</li>
    <li><b>Needs a modern browser</b> with WebAssembly: current Chrome, Edge, Firefox or Safari. It runs on your processor (no graphics card needed), and only one model is kept in memory at a time.</li>
  </ul>
  <p class="tool-note"><a href="/tools/?local=1">More tools that work with local AI</a> · <a href="/will-it-run/">Will it run on my PC?</a></p>
</section>
<noscript><p class="about">These demos need JavaScript.</p></noscript>`;
  return layout({
    title: 'Try AI in your browser: free, private, on your device | OpenOrbia',
    description: 'Run open-source AI in your browser with nothing to install: find a free tool by describing your task, and turn speech into text with Whisper. Nothing leaves your device.',
    path: '/try/',
    body,
    modules: ['try.js'],
  });
}

export const tryResponse = () => new Response(renderTry(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
