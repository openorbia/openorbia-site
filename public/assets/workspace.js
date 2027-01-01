// /workspace/: draws My Workspace from this device's storage (workspace-store.js). Tool names and facts come from the Launch List
// (tools.js); a saved slug that is no longer listed is shown as such and can be removed. All text is set as text, never as markup.
import { TOOLS } from './tools.js?v=37f3efe8f4';
import { load, store, clean, toggleSaved, addList, removeList, toggleInList, removeFlow, clearRecent, STARTER_LISTS, KEY } from './workspace-store.js?v=3724f0bf59';
import { optionsQuery } from './finder-pick.js?v=b962b797b5';

const bySlug = new Map(TOOLS.map(t => [t.slug, t]));
const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) (k === 'text' ? (e.textContent = v) : e.setAttribute(k, v));
  for (const k of kids) if (k) e.append(k);
  return e;
};
const msg = t => { $('ws-msg').textContent = t; };

function toolRow(slug, actions) {
  const t = bySlug.get(slug);
  const main = t ? el('a', { class: 'ws-tool', href: `/tool/${slug}/` }, el('b', { text: t.name }), el('span', { text: t.description }),
    el('small', { text: `${t.facts.freeTier}${t.facts.cardRequired === 'no' ? ' · No card' : ''}` }))
    : el('span', { class: 'ws-tool gone' }, el('b', { text: slug }), el('span', { text: 'No longer on the list.' }));
  return el('li', { class: 'ws-row' }, main, el('span', { class: 'ws-acts' }, ...actions));
}
const button = (text, onClick, label) => { const b = el('button', { class: 'ws-btn', type: 'button', text, 'aria-label': label }); b.addEventListener('click', onClick); return b; };
const empty = (html) => el('p', { class: 'ws-empty', text: html });
// "Share" (lib/my-stack.js): the list goes into a /my-stack/ link, the only time anything leaves this device, and only when pressed
const shareLink = (name, slugs) => `${location.origin}/my-stack/?${new URLSearchParams({ ...(name ? { n: name } : {}), t: slugs.filter(s => bySlug.has(s)).slice(0, 24).join(',') })}`;
const share = (name, slugs) => button('Share link', async () => {
  const url = shareLink(name, slugs);
  try { await navigator.clipboard.writeText(url); msg('Link copied. Anyone with it sees these tools; nothing is stored on OpenOrbia.'); }
  catch { prompt('Copy this link:', url); }
}, `Copy a share link for ${name || 'your saved tools'}`);

function draw() {
  const w = load();
  // saved tools
  $('ws-saved-n').textContent = w.saved.length ? `(${w.saved.length})` : '';
  const saved = $('ws-saved'); saved.replaceChildren();
  if (!w.saved.length) saved.append(el('p', { class: 'ws-empty' }, 'Nothing saved yet. Press ☆ Save on any ', el('a', { href: '/tools/', text: 'tool page' }), ' or in the ', el('a', { href: '/finder/', text: 'AI Finder' }), '.'));
  else {
    saved.append(el('ul', { class: 'ws-list' }, ...w.saved.map(s => toolRow(s, [button('Remove', () => { toggleSaved(s); draw(); }, `Remove ${bySlug.get(s)?.name || s} from saved`)]))));
    saved.append(el('p', { class: 'ws-share' }, share('My free AI stack', w.saved), el('span', { text: ' See it: ' }), el('a', { href: shareLink('My free AI stack', w.saved), text: 'my stack page' })));
    if (w.saved.length >= 2 && w.saved.length <= 4) saved.append(el('p', {}, el('a', { href: `/compare/?tools=${w.saved.join(',')}`, text: 'Compare your saved tools side by side' })));
  }
  // lists
  const lists = $('ws-lists'); lists.replaceChildren();
  const names = Object.keys(w.lists);
  if (!names.length) {
    lists.append(el('p', { class: 'ws-empty', text: 'Make your own lists of tools, like "My writing tools".' }),
      button('Start with suggested lists', () => { for (const n of STARTER_LISTS) addList(n); draw(); }));
  }
  for (const name of names) {
    const list = w.lists[name], add = el('select', { 'aria-label': `Add a saved tool to ${name}` }, el('option', { value: '', text: '+ Add a saved tool' }),
      ...w.saved.filter(s => !list.includes(s) && bySlug.has(s)).map(s => el('option', { value: s, text: bySlug.get(s).name })));
    add.addEventListener('change', () => { if (add.value) { toggleInList(name, add.value); draw(); } });
    lists.append(el('div', { class: 'ws-group' },
      el('h3', {}, el('span', { text: name }), list.some(s => bySlug.has(s)) ? share(name, list) : null, button('Delete list', () => { if (confirm(`Delete the list "${name}"? The tools stay saved.`)) { removeList(name); draw(); } }, `Delete the list ${name}`)),
      list.length ? el('ul', { class: 'ws-list' }, ...list.map(s => toolRow(s, [button('Remove', () => { toggleInList(name, s); draw(); }, `Remove from ${name}`)]))) : empty('No tools in this list yet.'),
      w.saved.length ? add : empty('Save tools first, then add them here.')));
  }
  // workflows
  const flows = $('ws-flows'); flows.replaceChildren();
  if (!w.flows.length) flows.append(el('p', { class: 'ws-empty' }, 'No saved workflows. In the ', el('a', { href: '/finder/', text: 'AI Finder' }), ', press ☆ Save this workflow.'));
  else flows.append(el('ul', { class: 'ws-flows' }, ...w.flows.map((f, i) => el('li', { class: 'ws-flow' },
    el('a', { href: `/finder/${optionsQuery(f)}`, class: 'ws-flow-t' }, el('b', { text: f.title }), f.at ? el('small', { text: ` saved ${f.at}` }) : null),
    el('ol', {}, ...f.steps.map(([label, slug]) => el('li', {}, el('span', { text: `${label}: ` }),
      slug && bySlug.has(slug) ? el('a', { href: `/tool/${slug}/`, text: bySlug.get(slug).name }) : el('span', { text: 'nothing fits yet' })))),
    button('Delete', () => { removeFlow(i); draw(); }, `Delete the workflow ${f.title}`)))));
  // recent
  const recent = $('ws-recent'); recent.replaceChildren();
  if (!w.recent.length) recent.append(empty('Tools you open show up here.'));
  else recent.append(el('ul', { class: 'ws-list' }, ...w.recent.filter(s => bySlug.has(s)).map(s => toolRow(s, [button(w.saved.includes(s) ? '★ Saved' : '☆ Save', () => { toggleSaved(s); draw(); })]))),
    button('Clear recently viewed', () => { clearRecent(); draw(); }));
}

$('ws-new').addEventListener('submit', e => { e.preventDefault(); const name = e.target.elements.name.value; addList(name); e.target.reset(); draw(); });
$('ws-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(load(), null, 2)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'openorbia-workspace.json' }); document.body.append(a); a.click(); a.remove();
  msg('Exported. Import the file on your other device.');
});
$('ws-import').addEventListener('change', async e => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  if (file.size > 200000) { msg('That file is too big to be a workspace.'); return; }
  try {
    const got = clean(JSON.parse(await file.text())), w = load();
    const lists = { ...got.lists, ...w.lists };
    for (const [n, l] of Object.entries(got.lists)) if (w.lists[n]) lists[n] = [...new Set([...w.lists[n], ...l])];
    store({ ...w, saved: [...new Set([...w.saved, ...got.saved])], lists, recent: w.recent.length ? w.recent : got.recent, flows: [...w.flows, ...got.flows] });
    msg(`Imported ${got.saved.length} saved tools, ${Object.keys(got.lists).length} lists and ${got.flows.length} workflows.`);
    draw();
  } catch { msg('That file is not an OpenOrbia workspace.'); }
  e.target.value = '';
});
$('ws-clear').addEventListener('click', () => {
  if (!confirm('Clear your saved tools, lists, workflows and recently viewed on this device?')) return;
  try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  draw(); msg('Cleared.');
});
addEventListener('storage', e => { if (e.key === KEY) draw(); });   // another tab changed it
draw();
