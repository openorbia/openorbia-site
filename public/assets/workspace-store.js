// My Workspace: saved tools, the visitor's own lists, recently viewed tools and saved AI Finder workflows. Everything is kept on this
// device only (localStorage, one key), never sent to OpenOrbia: no account, no cookie. It can be exported as a file and imported on
// another device. Only tool slugs and the visitor's own list names and goal words are stored, and everything read back is checked, so
// a broken or edited value can never break a page.
export const KEY = 'oo-workspace';
export const MAX = { recent: 12, flows: 30, lists: 20, perList: 60, saved: 200, name: 40, goal: 200 };
const empty = () => ({ v: 1, saved: [], lists: {}, recent: [], flows: [] });

const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;
const slugs = (a, max) => (Array.isArray(a) ? [...new Set(a.filter(s => typeof s === 'string' && SLUG.test(s)))].slice(0, max) : []);
const text = (s, max) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const OPT = /^[a-z]{2,8}$/;

// -> a clean workspace from anything (a stored value or an imported file)
export function clean(raw) {
  const w = empty();
  if (!raw || typeof raw !== 'object') return w;
  w.saved = slugs(raw.saved, MAX.saved);
  w.recent = slugs(raw.recent, MAX.recent);
  if (raw.lists && typeof raw.lists === 'object' && !Array.isArray(raw.lists)) {
    for (const [name, list] of Object.entries(raw.lists).slice(0, MAX.lists)) {
      const n = text(name, MAX.name);
      if (n && !Object.hasOwn(w.lists, n)) w.lists[n] = slugs(list, MAX.perList);
    }
  }
  if (Array.isArray(raw.flows)) {
    w.flows = raw.flows.slice(0, MAX.flows).map(f => f && typeof f === 'object' && {
      title: text(f.title, MAX.goal), q: text(f.q, MAX.goal),
      c: OPT.test(f.c) ? f.c : 'laptop', k: OPT.test(f.k) ? f.k : 'never', p: OPT.test(f.p) ? f.p : 'any',
      steps: Array.isArray(f.steps) ? f.steps.slice(0, 8).map(s => Array.isArray(s) && [text(s[0], 60), SLUG.test(s[1]) ? s[1] : null]).filter(Boolean) : [],
      at: typeof f.at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.at) ? f.at : '',
    }).filter(f => f && f.title);
  }
  return w;
}

export function load(storage = globalThis.localStorage) {
  try { return clean(JSON.parse(storage.getItem(KEY) || 'null')); } catch { return empty(); }
}
export function store(w, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(clean(w))); return true; } catch { return false; }   // storage full or blocked
}
const change = (fn, storage) => { const w = load(storage); fn(w); store(w, storage); try { dispatchEvent(new CustomEvent('oo-workspace')); } catch { /* not a browser */ } return w; };

export const isSaved = (slug, w = load()) => w.saved.includes(slug);
export const toggleSaved = (slug, storage) => change(w => { w.saved = w.saved.includes(slug) ? w.saved.filter(s => s !== slug) : [slug, ...w.saved]; }, storage);
export const addRecent = (slug, storage) => change(w => { w.recent = [slug, ...w.recent.filter(s => s !== slug)].slice(0, MAX.recent); }, storage);
export const clearRecent = storage => change(w => { w.recent = []; }, storage);
export const addList = (name, storage) => change(w => { const n = text(name, MAX.name); if (n && !Object.hasOwn(w.lists, n)) w.lists[n] = []; }, storage);
export const removeList = (name, storage) => change(w => { delete w.lists[name]; }, storage);
export const toggleInList = (name, slug, storage) => change(w => {
  if (!Object.hasOwn(w.lists, name)) return;
  w.lists[name] = w.lists[name].includes(slug) ? w.lists[name].filter(s => s !== slug) : [...w.lists[name], slug];
}, storage);
export const addFlow = (flow, storage) => change(w => {
  const f = clean({ flows: [flow] }).flows[0];
  if (f) w.flows = [f, ...w.flows.filter(x => !(x.q === f.q && x.c === f.c && x.k === f.k && x.p === f.p))];
}, storage);
export const removeFlow = (i, storage) => change(w => { w.flows.splice(i, 1); }, storage);

// the starting lists a new workspace offers (the visitor can rename or delete them)
export const STARTER_LISTS = ['My favorite AI tools', 'My writing tools', 'My business AI', 'My developer tools'];

// every [data-save="<slug>"] button under root: shows and flips whether that tool is saved
export function wireSaveButtons(root = document) {
  const paint = () => {
    const w = load();
    for (const b of root.querySelectorAll('[data-save]')) {
      const on = w.saved.includes(b.dataset.save);
      b.setAttribute('aria-pressed', String(on));
      b.textContent = on ? '★ Saved' : '☆ Save';
      b.hidden = false;
    }
  };
  root.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-save]');
    if (b) { toggleSaved(b.dataset.save); paint(); }
  });
  addEventListener('oo-workspace', paint);
  paint();
  return paint;
}
