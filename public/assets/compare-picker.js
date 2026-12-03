// /compare/ (lib/compare-index.js): the filters ("what do you need?") and the side-by-side table for the tools the visitor ticks.
// Only the facts already on each tool are used (tools.js, compare-rows.js); nothing is scored, nothing is sent anywhere. The ticked
// tools go in the address (?tools=a,b) so a comparison can be shared. A file of its own: the Content Security Policy forbids inline scripts.
import { toolBySlug } from './tools.js?v=8088557b07';
import { compareRows } from './compare-rows.js?v=977d7e042a';
import { formatChecked } from './facts.js?v=3513624924';
import { launchAction } from './launch-action.js?v=648804018c';

const MAX = 4;
const list = document.getElementById('cmpx-list');
if (list) {
  const rows = [...list.querySelectorAll('.cmpx-row')];
  const task = document.getElementById('cmpx-task');
  const flags = [...document.querySelectorAll('[data-f]')];
  const status = document.getElementById('cmpx-status');
  const out = document.getElementById('cmpx-out');
  const table = document.getElementById('cmpx-table');
  const note = document.getElementById('cmpx-note');
  const copy = document.getElementById('cmpx-copy');
  const copied = document.getElementById('cmpx-copied');
  const picks = list.querySelectorAll('.cmpx-pick');

  const fits = (d, on, t) => (!t || d.topics.split(' ').includes(t))
    && (!on.nocard || d.card === 'no')
    && (!on.local || d.local === '1')
    && (!on.mine || d.data === 'Runs on your computer' || d.data === 'Your server')
    && (!on.nopaid || d.paid === 'none')
    && (!on.noinstall || d.setup === 'Browser, ready to use');

  const selected = () => [...picks].filter(p => p.checked).map(p => p.value);

  function filter() {
    const on = Object.fromEntries(flags.map(f => [f.dataset.f, f.checked]));
    let shown = 0;
    for (const r of rows) {
      const ok = fits(r.dataset, on, task.value);
      r.hidden = !ok && !r.querySelector('.cmpx-pick').checked;
      if (ok) shown++;
    }
    status.textContent = `${shown} of ${rows.length} tools match.`;
  }

  const cell = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };

  function render() {
    const tools = selected().map(toolBySlug).filter(Boolean);
    out.hidden = tools.length < 2;
    if (tools.length < 2) { table.replaceChildren(); return; }
    const cols = tools.map(t => compareRows(t));
    const t = document.createElement('table');
    t.className = 'cmpx-table';
    const head = t.createTHead().insertRow();
    head.appendChild(cell('td', ''));
    for (const tool of tools) {
      const th = document.createElement('th'); th.scope = 'col';
      const a = document.createElement('a'); a.href = `/tool/${tool.slug}/`; a.textContent = tool.name;
      th.appendChild(a); head.appendChild(th);
    }
    const body = t.createTBody();
    cols[0].forEach(([label], i) => {
      const r = body.insertRow();
      const th = cell('th', label); th.scope = 'row'; r.appendChild(th);
      for (const c of cols) r.appendChild(cell('td', c[i][1]));
    });
    // "Get it": the tool's real link, from how it is set up; click-beacon.js (loaded on every page) counts the follow
    const get = body.insertRow();
    const gth = cell('th', 'Get it'); gth.scope = 'row'; get.appendChild(gth);
    for (const tool of tools) {
      const act = launchAction(tool), td = get.insertCell();
      const a = document.createElement('a');
      a.className = 'btn pri'; a.href = act.href; a.target = '_blank'; a.rel = 'noopener'; a.dataset.tool = tool.slug; a.textContent = act.label;
      td.appendChild(a);
    }
    table.replaceChildren(t);
    note.textContent = 'Facts checked against the official docs: ' + tools.map(x => `${x.name} ${formatChecked(x.facts.lastChecked) || 'Not confirmed'}`).join(' · ') + '.';
  }

  function onPick(e) {
    if (e.target.checked && selected().length > MAX) { e.target.checked = false; status.textContent = `You can compare up to ${MAX} tools at a time.`; return; }
    const url = new URL(location.href);
    const s = selected();
    if (s.length) url.searchParams.set('tools', s.join(',')); else url.searchParams.delete('tools');
    history.replaceState(null, '', url);
    render();
    filter();
  }

  const q = new URLSearchParams(location.search).get('tools');
  if (q) for (const slug of q.split(',').slice(0, MAX)) { const p = [...picks].find(x => x.value === slug); if (p) p.checked = true; }
  picks.forEach(p => p.addEventListener('change', onPick));
  task.addEventListener('change', filter);
  flags.forEach(f => f.addEventListener('change', filter));
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.href); copied.textContent = 'Link copied.'; } catch { copied.textContent = 'Copy the address from your browser.'; }
  });
  filter();
  render();
}
