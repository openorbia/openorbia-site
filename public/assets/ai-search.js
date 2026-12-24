/* /tools/: "Search by meaning" (lib/tools-page.js). A toggle beside the search: when it is on, the words typed are compared by meaning
   with every listed tool, on the visitor's device, and the closest tools are shown above the grid. "Clean up a noisy podcast" finds
   audio tools even when no word matches. The model (about 23 MB, all-MiniLM-L6-v2) and Transformers.js come from this site, pinned
   (public/assets/meaning.js); each tool's vector is ready-made (public/assets/tool-vectors.js). Nothing typed is sent anywhere.
   Nothing downloads until the toggle is pressed; on a phone, a data saver or a slow connection the first press says how big it is and a
   second press starts it. Once on, it stays on for the next visit (localStorage), and ?ai=1 turns it on from a link (the header search).
   Text goes in only as text (textContent), never as markup. */
// tools.js and the vectors (about 190 KB) load only when the toggle is first turned on
import { MB, toolText, textHash, unpackVector, dot, loadEmbedder, embed } from './meaning.js?v=e24494a539';

const $ = id => document.getElementById(id);
const input = $('q'), bar = $('ai-bar'), btn = $('ai-toggle'), note = $('ai-note'), res = $('ai-res'), list = $('ai-list');
const KEY = 'oo-ai';
const SHOW = 8;
const NOTE = note ? note.textContent : '';

const store = { get: () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }, set: on => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* private mode */ } } };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let on = false, asked = false, embedder = null, index = null, pool = [], timer = 0, runId = 0;

function small() {
  const c = navigator.connection || {};
  return window.matchMedia('(max-width: 700px)').matches || c.saveData || /(^|-)2g$|^3g$/.test(c.effectiveType || '') || c.type === 'cellular'
    || (navigator.deviceMemory && navigator.deviceMemory < 2);
}

// The model, then every tool's vector: ready-made where the tool's text still matches, read on the device where it changed
async function ready() {
  if (index) return;
  const [{ TOOLS }, { VECTORS }] = await Promise.all([import('./tools.js?v=ad577a16ec'), import('./tool-vectors.js?v=1522eff811')]);
  pool = TOOLS.filter(t => !t.founder);
  const files = new Map();
  embedder = await loadEmbedder(e => {
    if (e.status !== 'progress' && e.status !== 'done') return;
    const f = files.get(e.file) || { loaded: 0, total: 0 };
    if (e.status === 'progress') { f.loaded = e.loaded; f.total = e.total; } else f.loaded = f.total;
    files.set(e.file, f);
    let l = 0, t = 0; for (const v of files.values()) { l += v.loaded; t += v.total; }
    if (t > 1e6) note.textContent = `Downloading the model, once: ${(l / 1e6).toFixed(1)} of ${(t / 1e6).toFixed(1)} MB`;
  });
  const vecs = new Array(pool.length);
  const todo = [];
  pool.forEach((t, i) => {
    const v = VECTORS[t.slug];
    if (v && v[0] === textHash(toolText(t))) vecs[i] = unpackVector(v[1]); else todo.push(i);
  });
  for (let i = 0; i < todo.length; i += 16) {
    note.textContent = `Reading ${todo.length} new tool${todo.length === 1 ? '' : 's'}…`;
    const part = todo.slice(i, i + 16);
    const out = await embed(embedder, part.map(j => toolText(pool[j])));
    part.forEach((j, k) => { vecs[j] = out[k]; });
  }
  index = vecs;
}

function logoOf(t) {
  if (t.logo) {
    const img = el('img', 'logo');
    img.src = t.logo; img.alt = ''; img.width = 40; img.height = 40; img.loading = 'lazy'; img.decoding = 'async';
    img.style.setProperty('--s', '40px');
    return img;
  }
  const s = el('span', 'logo logo-initial', t.name.trim().charAt(0).toUpperCase());
  s.setAttribute('aria-hidden', 'true');
  s.style.setProperty('--s', '40px');
  return s;
}

function show(ranked, q) {
  list.replaceChildren(...ranked.map(({ t, score }) => {
    const li = el('li', 'ai-hit');
    const a = el('a', 'ai-name', t.name);
    a.href = `/tool/${t.slug}/`;
    const text = el('div', 'ai-text');
    const head = el('div', 'ai-head');
    head.append(a, el('span', 'ai-match', `${Math.max(0, Math.round(score * 100))}% match`));
    text.append(head, el('p', 'ai-d', t.facts.task || t.description));
    if (t.facts.freeTier) text.append(el('p', 'ai-f', `Free: ${t.facts.freeTier}`));
    li.append(logoOf(t), text);
    return li;
  }));
  $('ai-q').textContent = q;
  res.hidden = !ranked.length;
}

async function run() {
  const q = input.value.trim().slice(0, 200);
  const id = ++runId;
  if (q.length < 2) { res.hidden = true; note.textContent = 'On. Type what you need.'; return; }
  try {
    await ready();
    const [v] = await embed(embedder, [q]);
    if (id !== runId) return;
    const ranked = pool.map((t, i) => ({ t, score: dot(v, index[i]) })).sort((a, b) => b.score - a.score).slice(0, SHOW);
    show(ranked, q);
    note.textContent = `On. Compared with all ${pool.length} tools, on your device.`;
  } catch (e) {
    note.textContent = `It didn't work in this browser: ${e && e.message ? e.message : e}. The word search still works.`;
    setOn(false, true);
  }
}

function setOn(next, keepNote) {
  on = next;
  btn.setAttribute('aria-pressed', String(on));
  store.set(on);
  if (!on) { res.hidden = true; runId++; if (!keepNote) note.textContent = NOTE; return; }
  note.textContent = index ? 'On.' : 'Getting the model ready…';
  run();
}

if (input && bar && btn && res && list) {
  bar.hidden = false;
  btn.addEventListener('click', () => {
    if (on) { setOn(false); return; }
    if (!index && !asked && small()) {
      asked = true;
      note.textContent = `This downloads about ${MB} MB once, then runs on your device. On mobile data? Use Wi-Fi if you can. Press again to start.`;
      return;
    }
    setOn(true);
  });
  input.addEventListener('input', () => { if (!on) return; clearTimeout(timer); timer = setTimeout(run, 250); });
  // While it is on, Search reads the words by meaning on the page instead of asking the server, and the address keeps the search
  input.form.addEventListener('submit', e => {
    if (!on) return;
    e.preventDefault();
    const u = new URL(location.href);
    u.searchParams.set('q', input.value.trim().slice(0, 80));
    u.searchParams.set('ai', '1');
    history.replaceState(null, '', u);
    clearTimeout(timer);
    run();
  });
  const fromLink = new URLSearchParams(location.search).get('ai') === '1';
  if (store.get() || (fromLink && !small())) setOn(true);
  else if (fromLink) { asked = true; note.textContent = `Search by meaning downloads about ${MB} MB once, then runs on your device. Press it to start.`; }
}
