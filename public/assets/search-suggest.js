/* Instant answers under the search boxes (the header search on every page, and the homepage search): while someone types, the best three
   matching tools appear with what is free and the catch, from the checked Launch List facts. Everything runs in the browser, so nothing
   typed is sent anywhere. It only ranks by how many of the person's words appear in a tool's own description, task and free-tier text
   (the matcher of /request/, public/assets/free-setup.js) and never picks a "best" tool. Enter still searches /tools/ as before.
   nav.js loads this file the first time a search box is focused, so a page that never uses search never fetches the tool list.
   Text goes in only as text (textContent), never as markup. */
import { suggest } from './free-setup.js?v=df67c46b67';
import { accessLabel } from './facts.js?v=3513624924';

const MIN = 3;
let styled = false;
const CSS = '.ss-wrap{position:relative}'
  + '.ss-box{position:absolute;z-index:60;top:calc(100% + 6px);left:0;right:0;min-width:min(340px,92vw);margin:0;padding:6px;border:1px solid var(--line,rgba(255,255,255,.16));border-radius:14px;background:#0d1230;box-shadow:0 18px 50px rgba(0,0,0,.5);text-align:left;font-size:14px}'
  + '.ss-box[hidden]{display:none}'
  + '.ss-box ul{list-style:none;margin:0;padding:0;display:grid;gap:2px}'
  + '.ss-box a{display:grid;gap:2px;padding:9px 10px;border-radius:10px;color:var(--ink,#eef1ff);text-decoration:none}'
  + '.ss-box a:hover,.ss-box a:focus-visible{background:rgba(143,166,255,.14);outline:none}'
  + '.ss-box b{font-weight:700}'
  + '.ss-box .ss-free{font-size:12.5px;color:var(--cyan,#7fe7ff)}'
  + '.ss-box .ss-d{font-size:13px;color:var(--muted,#a9b1d6);overflow-wrap:anywhere}'
  + '.ss-box .ss-more{display:block;padding:8px 10px 4px;font-size:13px;color:var(--blue-l,#9fb3ff)}'
  + '.ss-box .ss-ai{color:#c4b0ff}'
  + '.ss-box .ss-none{margin:0;padding:8px 10px;color:var(--muted,#a9b1d6)}';

// "Search by meaning" on /tools/ (public/assets/ai-search.js): the same words, compared by meaning on the device
function meaning(q) {
  const a = document.createElement('a');
  a.className = 'ss-more ss-ai';
  a.href = `/tools/?${new URLSearchParams({ q, ai: '1' })}`;
  a.textContent = '✦ Search by meaning, on your device';
  return a;
}

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function attach(input) {
  if (!input || input.dataset.ssReady) return;
  input.dataset.ssReady = '1';
  if (!styled) { const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); styled = true; }
  const form = input.closest('form') || input.parentElement;
  form.classList.add('ss-wrap');
  const box = document.createElement('div');
  box.className = 'ss-box';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Top matches');
  box.setAttribute('aria-live', 'polite');
  box.hidden = true;
  form.append(box);

  const render = () => {
    const q = input.value.trim();
    box.textContent = '';
    if (q.length < MIN) { box.hidden = true; return; }
    const found = suggest(q);
    if (!found.length) {
      const p = document.createElement('p');
      p.className = 'ss-none';
      p.textContent = 'No tool matches those words yet. Press Enter to search every tool.';
      box.append(p, meaning(q));
      box.hidden = false;
      return;
    }
    const ul = document.createElement('ul');
    for (const t of found) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `/tool/${t.slug}/`;
      const name = document.createElement('b'); name.textContent = t.name;
      const free = document.createElement('span'); free.className = 'ss-free'; free.textContent = accessLabel(t.facts) || 'Pricing not confirmed';
      const d = document.createElement('span'); d.className = 'ss-d'; d.textContent = cut(t.description || '', 96);
      a.append(name, free, d);
      li.append(a);
      ul.append(li);
    }
    box.append(ul);
    const more = document.createElement('a');
    more.className = 'ss-more';
    more.href = `/tools/?${new URLSearchParams({ q })}`;
    more.textContent = 'See every match';
    box.append(more, meaning(q));
    box.hidden = false;
  };

  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 120); });
  input.addEventListener('keydown', e => { if (e.key === 'Escape') box.hidden = true; });
  form.addEventListener('focusout', e => { if (!form.contains(e.relatedTarget)) box.hidden = true; });
  document.addEventListener('click', e => { if (!form.contains(e.target)) box.hidden = true; });
  if (input.value.trim().length >= MIN) render();
}
