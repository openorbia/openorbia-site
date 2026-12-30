// The admin dashboard at /admin/ (lib/admin-page.js draws the frame). Reads and writes only through /api/admin/ (lib/admin-api.js), which
// checks the admin on the server for every request; nothing here is a security boundary. Every value from the server is put on the page
// with textContent (the h() helper), never as HTML.

const view = document.getElementById('adm-view');
const titleEl = document.getElementById('adm-title');
const app = document.getElementById('adm');

// ---- small helpers ----

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const kid of kids.flat()) if (kid) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
};
const fmt = n => new Intl.NumberFormat('en-US').format(Number(n) || 0);
const signed = n => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '0');
const CATS = { biz: 'Small businesses', job: 'Job seekers', sec: 'Security teams', dev: 'Developers' };
// Stored times are UTC ("2026-11-23 06:01:02" or ISO); shown in the viewer's own time, with the UTC value on hover
const toDate = s => (s ? new Date(/[zZ]$/.test(s) ? s : `${String(s).replace(' ', 'T')}Z`) : null);
const when = s => { const d = toDate(s); return d && !Number.isNaN(d.getTime()) ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'; };
const timeCell = s => h('td', { title: s ? `${s} UTC` : null, text: when(s) });

function setView(...nodes) { view.replaceChildren(...nodes.filter(Boolean)); }
const loading = (msg = 'Loading…') => h('div', { class: 'adm-loading', role: 'status', text: msg });
const errorBox = (msg, retry) => h('div', { class: 'adm-error', role: 'alert' }, msg, retry ? [' ', h('button', { class: 'adm-btn ghost small', type: 'button', onclick: retry, text: 'Try again' })] : null);

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api/admin/${path}`, {
    method, credentials: 'same-origin', cache: 'no-store',
    headers: body ? { 'content-type': 'application/json', accept: 'application/json' } : { accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* not JSON: Access sign-in page or an outage */ }
  if (!res.ok || !data || data.ok === false) {
    const err = new Error((data && data.error) || (res.status === 401 || res.status === 403 ? 'Your sign-in has expired. Reload the page.' : `Request failed (${res.status}).`));
    err.status = res.status;
    throw err;
  }
  return data;
}

function panel(title, body, actions) {
  return h('section', { class: 'panel' }, h('header', {}, h('h2', { text: title }), actions || null), h('div', { class: 'body' }, body));
}
const stat = (k, v, s) => h('div', { class: 'card stat' }, h('div', { class: 'k', text: k }), h('div', { class: 'v', text: v }), s ? h('div', { class: 's', text: s }) : null);
const statusTag = s => h('span', { class: `tag ${s}`, text: s === 'open' ? 'Voting open' : s === 'closed' ? 'Closed' : s === 'upcoming' ? 'Upcoming' : s });

// A table with optional client-side search and sorting. columns: [{ key, label, num, render(row) -> node|string, sort(row) }]
function table(columns, rows, { search = null, onRow = null, empty = 'Nothing here yet.' } = {}) {
  let sortKey = null, dir = -1, q = '';
  const tbody = h('tbody');
  const draw = () => {
    let list = rows;
    if (q && search) list = list.filter(r => search(r).toLowerCase().includes(q));
    if (sortKey) {
      const col = columns.find(c => c.key === sortKey);
      const val = col.sort || (r => r[col.key]);
      list = [...list].sort((a, b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : 0) * dir; });
    }
    tbody.replaceChildren(...(list.length ? list.map(r => {
      const tr = h('tr', onRow ? { class: 'click', tabindex: '0' } : {}, columns.map(c => {
        const v = c.render ? c.render(r) : r[c.key];
        return v instanceof HTMLTableCellElement ? v : h('td', { class: c.num ? 'num' : c.wrap ? 'wrap' : null }, v ?? '—');
      }));
      if (onRow) { tr.addEventListener('click', () => onRow(r)); tr.addEventListener('keydown', e => { if (e.key === 'Enter') onRow(r); }); }
      return tr;
    }) : [h('tr', {}, h('td', { class: 'empty', colspan: String(columns.length), text: q ? 'No matches.' : empty }))]));
  };
  const head = h('tr', {}, columns.map(c => h('th', { class: c.num ? 'num' : null, scope: 'col' },
    c.nosort ? c.label : h('button', { type: 'button', onclick: () => { dir = sortKey === c.key ? -dir : (c.num ? -1 : 1); sortKey = c.key; draw(); }, text: c.label }))));
  draw();
  const wrap = h('div', {}, h('div', { class: 'tbl-wrap' }, h('table', {}, h('thead', {}, head), tbody)));
  if (search) {
    const input = h('input', { type: 'search', placeholder: 'Search this table', 'aria-label': 'Search this table', oninput: e => { q = e.target.value.trim().toLowerCase(); draw(); } });
    wrap.prepend(h('div', { class: 'filters', style: 'margin-bottom:12px' }, input));
  }
  return wrap;
}

// A bar chart as inline SVG. points: [{ label, n }]
function barChart(points, { height = 180, labelEvery = null } = {}) {
  if (!points.length) return h('p', { class: 'note', text: 'No votes in this period.' });
  const W = 720, H = height, pad = { l: 36, r: 8, t: 10, b: 26 };
  const max = Math.max(1, ...points.map(p => p.n));
  const bw = (W - pad.l - pad.r) / points.length;
  const every = labelEvery || Math.max(1, Math.ceil(points.length / 8));
  const y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const kids = [svg('line', { class: 'axis', x1: pad.l, x2: W - pad.r, y1: H - pad.b, y2: H - pad.b })];
  for (const t of [0, Math.round(max / 2), max]) kids.push(svg('text', { x: pad.l - 6, y: y(t) + 4, 'text-anchor': 'end' }, fmt(t)));
  points.forEach((p, i) => {
    const x = pad.l + i * bw;
    kids.push(svg('rect', { class: 'bar', x: x + bw * 0.12, y: y(p.n), width: Math.max(1, bw * 0.76), height: Math.max(0, H - pad.b - y(p.n)), rx: 2 },
      svg('title', {}, `${p.label}: ${fmt(p.n)} vote${p.n === 1 ? '' : 's'}`)));
    if (i % every === 0) kids.push(svg('text', { x: x + bw / 2, y: H - 8, 'text-anchor': 'middle' }, p.short || p.label));
  });
  return svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Bar chart, ${points.length} bars, highest ${fmt(max)}` }, kids);
}
// Fill in the days with no votes, so the chart's spacing is true
function dailySeries(rows, days) {
  const map = new Map(rows.map(r => [r.day || r.t, r.n]));
  const out = [];
  const end = new Date(); end.setUTCHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 86400000).toISOString().slice(0, 10);
    out.push({ label: d, short: d.slice(5), n: map.get(d) || 0 });
  }
  return out;
}

// ---- views ----

async function overviewView() {
  const d = await api('overview');
  const t = d.totals;
  const cards = h('div', { class: 'adm-cards' },
    stat('Total launches', fmt(t.launches), `${d.weeks.length} launch week${d.weeks.length === 1 ? '' : 's'}`),
    stat('Total votes', fmt(t.votes), 'Visitor votes stored'),
    stat('Week 1 launches', fmt(t.week1)),
    stat('Active launches', fmt(t.active), 'Voting open right now'),
    stat('Votes, last 24 h', fmt(t.votes24h), `${fmt(t.votes7d)} in the last 7 days`),
    stat('Admin adjustments', signed(t.adjustmentNet), `${fmt(t.adjustments)} active, not in public totals`),
  );
  const allMatch = d.integrity.every(w => w.match) && d.orphans === 0;
  const integrity = table([
    { key: 'week', label: 'Week', num: true },
    { key: 'displayed', label: 'Displayed total', num: true, render: r => fmt(r.displayed) },
    { key: 'stored', label: 'Stored vote rows', num: true, render: r => fmt(r.stored) },
    { key: 'match', label: 'Check', render: r => h('span', { class: `tag ${r.match ? 'ok' : 'bad'}`, text: r.match ? 'Match' : 'Mismatch' }) },
  ], d.integrity, { empty: 'No launch weeks yet.' });
  const activity = activityTable(d.recentActivity);
  const top = table([
    { key: 'name', label: 'Launch', render: r => h('td', {}, h('a', { href: `#launch/${r.slug}`, text: r.name })) },
    { key: 'launch_week', label: 'Week', num: true },
    { key: 'votes', label: 'Votes', num: true, render: r => fmt(r.votes) },
  ], d.top, { empty: 'No votes yet.' });
  setView(
    h('div', { class: 'filters' }, h('span', { class: 'note', text: `Updated ${when(d.generatedAt)}` }), h('button', { class: 'adm-btn ghost small', type: 'button', onclick: route, text: 'Refresh' })),
    cards,
    panel('Voting activity, last 30 days', barChart(dailySeries(d.perDay, 30))),
    h('div', { class: 'grid-2' },
      panel('Stored rows vs displayed totals', [integrity, h('p', { class: 'note', style: 'margin-top:10px' },
        allMatch ? 'Every public total equals the vote rows stored for it.' : `Something does not add up${d.orphans ? `: ${fmt(d.orphans)} vote rows point at a launch that no longer exists` : ''}.`)]),
      panel('Top launches', top)),
    panel('Recent administrative activity', activity, h('a', { href: '#audit', class: 'note', text: 'Full audit log' })),
  );
}

function activityTable(entries) {
  return table([
    { key: 'created_at', label: 'When', render: r => timeCell(r.created_at) },
    { key: 'admin_email', label: 'Admin' },
    { key: 'action', label: 'Action', render: r => h('span', { class: 'tag admin', text: r.action }) },
    { key: 'target', label: 'Launch', render: r => (r.target ? h('a', { href: `#launch/${r.target}`, text: r.target }) : '—') },
    { key: 'details', label: 'Details', wrap: true, nosort: true, render: r => h('td', { class: 'wrap' },
      r.details.delta !== undefined ? `${signed(r.details.delta)} · ` : '', r.details.reason || '') },
  ], entries, { empty: 'No administrative changes yet.' });
}

const state = { week: '', category: '', q: '' };
async function launchesView() {
  const params = new URLSearchParams();
  if (state.week) params.set('week', state.week);
  if (state.category) params.set('category', state.category);
  if (state.q) params.set('q', state.q);
  const d = await api(`launches?${params}`);
  const week = h('select', { 'aria-label': 'Launch week', onchange: e => { state.week = e.target.value; route(); } },
    h('option', { value: '', text: 'All weeks' }), d.weeks.map(w => h('option', { value: String(w), selected: String(w) === state.week, text: `Week ${w}` })));
  const cat = h('select', { 'aria-label': 'Category', onchange: e => { state.category = e.target.value; route(); } },
    h('option', { value: '', text: 'All categories' }), Object.entries(d.categories).map(([k, v]) => h('option', { value: k, selected: k === state.category, text: v })));
  let timer;
  const search = h('input', { type: 'search', placeholder: 'Search by tool name', 'aria-label': 'Search by tool name', value: state.q,
    oninput: e => { clearTimeout(timer); timer = setTimeout(() => { state.q = e.target.value.trim().slice(0, 80); route({ keepFocus: 'q' }); }, 300); } });
  search.dataset.focus = 'q';
  const tbl = table([
    { key: 'rank', label: 'Rank', num: true, render: r => (r.status === 'upcoming' ? '—' : `${r.tied ? '=' : ''}${r.rank}`) },
    { key: 'name', label: 'Tool', render: r => h('td', {}, h('a', { href: `#launch/${r.slug}`, text: r.name })) },
    { key: 'category', label: 'Category', render: r => CATS[r.category] || r.category },
    { key: 'launch_week', label: 'Week', num: true },
    { key: 'status', label: 'Status', render: r => h('td', {}, statusTag(r.status)) },
    { key: 'votes', label: 'Votes', num: true, render: r => fmt(r.votes) },
    { key: 'adjustment', label: 'Adjustment', num: true, render: r => h('td', { class: `num ${r.adjustment > 0 ? 'pos' : r.adjustment < 0 ? 'neg' : ''}`, text: r.adjustment ? signed(r.adjustment) : '—' }) },
    { key: 'last_vote', label: 'Last vote', render: r => timeCell(r.last_vote) },
  ], d.launches, { onRow: r => { location.hash = `launch/${r.slug}`; }, empty: 'No launches match.' });
  setView(
    h('div', { class: 'filters' }, week, cat, search, h('span', { class: 'note', text: `${fmt(d.launches.length)} launch${d.launches.length === 1 ? '' : 'es'}` }),
      h('button', { class: 'adm-btn ghost small', type: 'button', onclick: () => route(), text: 'Refresh' })),
    panel('Launches and current rankings', [tbl, h('p', { class: 'note', style: 'margin-top:10px', text: 'Ranks follow the public rule: per launch week and category, by visitor votes; equal votes share a rank.' })]),
  );
}

async function launchView(slug) {
  const d = await api(`launches/${encodeURIComponent(slug)}`);
  const l = d.launch;
  titleEl.textContent = l.name;
  const info = h('dl', { class: 'kv' },
    h('dt', { text: 'Slug' }), h('dd', {}, h('code', { text: l.slug })),
    h('dt', { text: 'Category' }), h('dd', { text: CATS[l.category] || l.category }),
    h('dt', { text: 'Maker' }), h('dd', { text: l.maker_name }),
    h('dt', { text: 'Launch week' }), h('dd', { text: `Week ${l.launch_week} (${l.launch_date})` }),
    h('dt', { text: 'Voting' }), h('dd', {}, statusTag(l.status), ` ${when(l.opensAt)} to ${when(l.closesAt)}`),
    h('dt', { text: 'Public page' }), h('dd', {}, h('a', { href: `/launch/${l.slug}/`, text: `/launch/${l.slug}/` })),
    h('dt', { text: 'On the site' }), h('dd', {}, l.hidden ? [h('span', { class: 'tag bad', text: 'Hidden' }), ` ${l.hidden.reason} `] : [h('span', { class: 'tag ok', text: 'Shown' }), ' '],
      hideButton({ slug: l.slug, name: l.name, hidden: !!l.hidden }, () => route())),
  );
  const cards = h('div', { class: 'adm-cards' },
    stat('Visitor votes', fmt(l.votes), 'The public total'),
    stat('Public rank', l.status === 'upcoming' ? '—' : `${l.tied ? '=' : ''}${l.rank}`, `In ${CATS[l.category] || l.category}, week ${l.launch_week}`),
    stat('Admin adjustment', signed(l.adjustment), 'Active, labeled, not public'),
    stat('Votes incl. adjustments', fmt(l.adjusted), `Would rank ${l.adjusted_rank}`),
  );
  const hours = d.perHour.map(p => ({ label: `${p.hour}:00 UTC`, short: p.hour.slice(5, 10), n: p.n }));
  const votes = table([
    { key: 'created_at', label: 'Time', render: r => timeCell(r.created_at) },
    { key: 'voter', label: 'Voter (hash)', render: r => h('td', {}, h('code', { text: r.voter })) },
    { key: 'voter_launches', label: 'Launches this voter upvoted this week', num: true, render: r => fmt(r.voter_launches) },
  ], d.votes, { search: r => `${r.voter} ${r.created_at}`, empty: 'No votes yet.' });
  setView(
    h('p', { class: 'back' }, h('a', { href: '#launches', text: '← All launches' })),
    cards,
    h('div', { class: 'grid-2' }, panel('Launch details', info), panel('Votes per hour', barChart(hours))),
    h('div', { class: 'grid-2' },
      panel('Adjust this launch', [h('div', { class: 'callout', style: 'margin-bottom:14px', text: 'Recorded as a labeled administrative adjustment under your name, never as visitor votes. Public totals do not change.' }), adjustForm({ launches: [l], getSelected: () => [l.slug], single: true }).form]),
      panel('Adjustment history', historyTable(d.adjustments, { showLaunch: false }))),
    panel(`Individual vote records (${fmt(d.votesShown)}${d.votesShown >= 1000 ? ', newest 1,000' : ''})`, [votes,
      h('p', { class: 'note', style: 'margin-top:10px', text: 'The voter hash is a keyed HMAC of IP address and browser, different every launch week. It cannot be turned back into either.' })]),
  );
}

async function votesView() {
  const p = new URLSearchParams(location.hash.split('?')[1] || '');
  const offset = Math.max(0, Number(p.get('offset')) || 0), limit = 100;
  const week = p.get('week') || '', slug = p.get('slug') || '';
  const q = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (week) q.set('week', week);
  if (slug) q.set('slug', slug);
  const [d, list] = await Promise.all([api(`votes?${q}`), api('launches')]);
  const go = changes => { const n = new URLSearchParams({ week, slug, ...changes }); for (const [k, v] of [...n]) if (!v || v === '0') n.delete(k); location.hash = `votes?${n}`; };
  const weekSel = h('select', { 'aria-label': 'Launch week', onchange: e => go({ week: e.target.value, offset: '0' }) },
    h('option', { value: '', text: 'All weeks' }), list.weeks.map(w => h('option', { value: String(w), selected: String(w) === week, text: `Week ${w}` })));
  const slugSel = h('select', { 'aria-label': 'Launch', onchange: e => go({ slug: e.target.value, offset: '0' }) },
    h('option', { value: '', text: 'All launches' }), list.launches.map(l => h('option', { value: l.slug, selected: l.slug === slug, text: `${l.name} (week ${l.launch_week})` })));
  const tbl = table([
    { key: 'created_at', label: 'Time', render: r => timeCell(r.created_at) },
    { key: 'name', label: 'Launch', render: r => h('td', {}, h('a', { href: `#launch/${r.launch_slug}`, text: r.name || r.launch_slug })) },
    { key: 'launch_week', label: 'Week', num: true },
    { key: 'voter', label: 'Voter (hash)', render: r => h('td', {}, h('code', { text: r.voter })) },
  ], d.votes, { search: r => `${r.name} ${r.voter} ${r.created_at}`, empty: 'No votes match.' });
  const pager = h('div', { class: 'filters', style: 'margin-top:12px' },
    h('button', { class: 'adm-btn ghost small', type: 'button', disabled: offset === 0, onclick: () => go({ offset: String(Math.max(0, offset - limit)) }), text: '← Newer' }),
    h('span', { class: 'note', text: d.total ? `${fmt(offset + 1)}–${fmt(Math.min(offset + limit, d.total))} of ${fmt(d.total)}` : '0 votes' }),
    h('button', { class: 'adm-btn ghost small', type: 'button', disabled: offset + limit >= d.total, onclick: () => go({ offset: String(offset + limit) }), text: 'Older →' }));
  setView(h('div', { class: 'filters' }, weekSel, slugSel), panel('Individual vote records', [tbl, pager]));
}

async function analyticsView() {
  const p = new URLSearchParams(location.hash.split('?')[1] || '');
  const want = p.get('week') || '', bucket = p.get('bucket') === 'hour' ? 'hour' : 'day';
  const s = await api(`suspicious${want ? `?week=${encodeURIComponent(want)}` : ''}`);
  const hist = await api(`history?week=${s.week}&bucket=${bucket}`);
  const go = changes => { location.hash = `analytics?${new URLSearchParams({ week: String(s.week), bucket, ...changes })}`; };
  const weekSel = h('select', { 'aria-label': 'Launch week', onchange: e => go({ week: e.target.value }) }, s.weeks.map(w => h('option', { value: String(w), selected: w === s.week, text: `Week ${w}` })));
  const bucketSel = h('select', { 'aria-label': 'Group by', onchange: e => go({ bucket: e.target.value }) },
    h('option', { value: 'day', selected: bucket === 'day', text: 'Per day' }), h('option', { value: 'hour', selected: bucket === 'hour', text: 'Per hour' }));
  const points = hist.series.map(r => ({ label: bucket === 'hour' ? `${r.t}:00 UTC` : r.t, short: bucket === 'hour' ? r.t.slice(5) : r.t.slice(5), n: r.n }));
  const flag = (n, word) => h('span', { class: `tag ${n ? 'warn' : 'ok'}`, text: n ? `${fmt(n)} ${word}` : 'None' });
  const T = s.thresholds;
  setView(
    h('div', { class: 'filters' }, weekSel, bucketSel, h('span', { class: 'note', text: `${fmt(s.totalVotes)} votes for ${fmt(s.launchCount)} launches` }),
      h('button', { class: 'adm-btn ghost small', type: 'button', onclick: () => route(), text: 'Refresh' })),
    h('div', { class: 'callout', text: 'These checks point at patterns worth a look; none of them is proof of cheating. A sudden rush often means a maker shared their launch. The public promise (How voting works): votes are never removed automatically, and any removal is announced with how many and why.' }),
    panel(`Vote history, week ${s.week}`, barChart(points)),
    h('div', { class: 'adm-cards' },
      h('div', { class: 'card stat' }, h('div', { class: 'k', text: 'Duplicate rows' }), h('div', { class: 'v' }, flag(s.duplicates, 'duplicates')), h('div', { class: 's', text: 'The primary key prevents them' })),
      h('div', { class: 'card stat' }, h('div', { class: 'k', text: 'Outside voting window' }), h('div', { class: 'v' }, flag(s.outside.reduce((a, r) => a + r.n, 0), 'votes')), h('div', { class: 's', text: 'Should always be none' })),
      h('div', { class: 'card stat' }, h('div', { class: 'k', text: 'Minute bursts' }), h('div', { class: 'v' }, flag(s.bursts.length, 'found')), h('div', { class: 's', text: `${T.burstPerMinute}+ votes for one launch in a minute` })),
      h('div', { class: 'card stat' }, h('div', { class: 'k', text: 'Voters upvoting most launches' }), h('div', { class: 'v' }, flag(s.manyLaunches.length, 'hashes')), h('div', { class: 's', text: `${T.manyLaunchesUsed}+ launches in the week` })),
    ),
    h('div', { class: 'grid-2' },
      panel('Bursts within one minute', table([
        { key: 'launch_slug', label: 'Launch', render: r => h('td', {}, h('a', { href: `#launch/${r.launch_slug}`, text: r.launch_slug })) },
        { key: 'minute', label: 'Minute (UTC)' },
        { key: 'n', label: 'Votes', num: true },
      ], s.bursts, { empty: 'No bursts.' })),
      panel('Votes concentrated in one hour', table([
        { key: 'launch_slug', label: 'Launch', render: r => h('td', {}, h('a', { href: `#launch/${r.launch_slug}`, text: r.launch_slug })) },
        { key: 'peak_hour', label: 'Peak hour (UTC)' },
        { key: 'peak_votes', label: 'In that hour', num: true },
        { key: 'total', label: 'Total', num: true },
        { key: 'share', label: 'Share', num: true, render: r => `${Math.round(r.share * 100)}%` },
      ], s.concentrated, { empty: `No launch with ${T.concentrationMin}+ votes got ${Math.round(T.concentrationShare * 100)}% of them in one hour.` })),
    ),
    panel('Voter hashes that upvoted many launches', table([
      { key: 'voter', label: 'Voter (hash)', render: r => h('td', {}, h('code', { text: r.voter })) },
      { key: 'launches', label: 'Launches', num: true },
      { key: 'first_vote', label: 'First vote', render: r => timeCell(r.first_vote) },
      { key: 'last_vote', label: 'Last vote', render: r => timeCell(r.last_vote) },
    ], s.manyLaunches, { search: r => r.voter, empty: 'None.' })),
    s.outside.length ? panel('Votes stored outside the voting window', table([
      { key: 'launch_slug', label: 'Launch' }, { key: 'n', label: 'Votes', num: true },
    ], s.outside)) : null,
  );
}

// ---- adjusting votes: the main job of this dashboard ----

const DEFAULT_DELTA = Number(app.dataset.defaultDelta) || 40;
const say = (box, cls, msg) => box.replaceChildren(h('div', { class: `flash ${cls}`, role: cls === 'err' ? 'alert' : 'status', text: msg }));

// The form, with its review step. launches: rows from /api/admin/launches; getSelected() -> the chosen slugs.
function adjustForm({ launches, getSelected, single = false }) {
  const flash = h('div');
  const delta = h('input', { name: 'delta', type: 'number', step: '1', min: '-1000', max: '1000', value: String(DEFAULT_DELTA), required: true });
  const reason = h('textarea', { name: 'reason', required: true, minlength: '10', maxlength: '500', placeholder: 'Why this adjustment is being made (kept in the audit log)' });
  const count = h('p', { class: 'note' });
  const review = h('div');
  const bySlug = new Map(launches.map(l => [l.slug, l]));
  const refreshCount = () => {
    if (single) return;
    const n = getSelected().length;
    count.textContent = n ? `${n} launch${n === 1 ? '' : 'es'} selected` : 'No launches selected yet: tick them in the list above.';
  };
  const form = h('form', { class: 'form', novalidate: true },
    single ? null : count,
    h('div', { class: 'form-row' },
      h('label', {}, 'Reason (required, 10–500 characters)', reason),
      h('label', {}, 'Votes to add (use − to remove)', delta, h('span', { class: 'note', text: `Whole number, −1000 to 1000. Starts at ${DEFAULT_DELTA}.` }))),
    h('div', {}, h('button', { class: 'adm-btn', type: 'submit', text: 'Review adjustment' })),
    flash, review);

  form.addEventListener('submit', e => {
    e.preventDefault();
    review.replaceChildren(); flash.replaceChildren();
    const slugs = getSelected();
    const d = Number(delta.value), r = reason.value.trim();
    if (!slugs.length) return say(flash, 'err', 'Choose at least one launch.');
    if (!Number.isInteger(d) || d === 0 || Math.abs(d) > 1000) return say(flash, 'err', 'Votes to add must be a whole number from −1000 to 1000, not 0.');
    if (r.length < 10 || r.length > 500) return say(flash, 'err', 'Give a reason of 10 to 500 characters.');
    const rows = slugs.map(s => bySlug.get(s)).filter(Boolean);
    const negative = rows.filter(l => l.adjusted + d < 0);
    if (negative.length) return say(flash, 'err', `That would take ${negative.map(l => l.name).join(', ')} below zero.`);
    const confirmBtn = h('button', { class: 'adm-btn', type: 'button', text: `Confirm: record ${rows.length} adjustment${rows.length === 1 ? '' : 's'}` });
    const cancel = h('button', { class: 'adm-btn ghost', type: 'button', text: 'Back', onclick: () => review.replaceChildren() });
    review.replaceChildren(h('div', { class: 'confirm', role: 'group', 'aria-label': 'Review the adjustment' },
      h('h3', { text: 'Review before recording' }),
      h('p', { class: 'note', text: `${signed(d)} for each launch below, as a labeled administrative adjustment under your name. Visitor votes and the public totals do not change.` }),
      h('p', { class: 'note' }, 'Reason: ', h('b', { text: r })),
      table([
        { key: 'name', label: 'Launch' },
        { key: 'votes', label: 'Visitor votes', num: true, render: l => fmt(l.votes) },
        { key: 'adjustment', label: 'Adjustment', num: true, render: l => `${signed(l.adjustment)} → ${signed(l.adjustment + d)}` },
        { key: 'adjusted', label: 'Combined', num: true, render: l => `${fmt(l.adjusted)} → ${fmt(l.adjusted + d)}` },
      ], rows),
      h('div', { class: 'filters', style: 'margin-top:12px' }, confirmBtn, cancel)));
    confirmBtn.focus();
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true; cancel.disabled = true;
      try {
        const res = await api('adjustments', { method: 'POST', body: { slugs, delta: d, reason: r } });
        review.replaceChildren();
        say(flash, 'ok', `Recorded ${res.adjustments.length} adjustment${res.adjustments.length === 1 ? '' : 's'}.`);
        if (!single) adjustState.selected.clear();
        setTimeout(() => route(), 900);
      } catch (err) {
        say(flash, 'err', err.message);
        confirmBtn.disabled = false; cancel.disabled = false;
      }
    });
  });
  refreshCount();
  return { form, refreshCount };
}

function historyTable(rows, { showLaunch = true } = {}) {
  // the active rows of each bulk batch, so a whole batch can be reverted in one go
  const activeInBatch = new Map();
  for (const r of rows) if (r.batch_id && !r.reverted_at) activeInBatch.set(r.batch_id, [...(activeInBatch.get(r.batch_id) || []), r.id]);
  return table([
    { key: 'created_at', label: 'When', render: r => timeCell(r.created_at) },
    showLaunch ? { key: 'launch_slug', label: 'Launch', render: r => h('td', {}, h('a', { href: `#launch/${r.launch_slug}`, text: r.name || r.launch_slug })) } : null,
    { key: 'delta', label: 'Change', num: true, render: r => h('td', { class: `num ${r.delta > 0 ? 'pos' : 'neg'}`, text: signed(r.delta) }) },
    { key: 'reason', label: 'Reason', wrap: true },
    { key: 'admin_email', label: 'Admin' },
    { key: 'batch_id', label: 'Batch', render: r => h('td', { title: r.batch_id || '' }, r.batch_id ? h('code', { text: r.batch_id.slice(0, 8) }) : '—') },
    { key: 'reverted_at', label: 'State', nosort: true, render: r => {
      if (r.reverted_at) return h('td', {}, h('span', { class: 'tag closed', title: `Reverted by ${r.reverted_by}: ${r.revert_reason}`, text: `Reverted ${when(r.reverted_at)}` }));
      const batch = activeInBatch.get(r.batch_id) || [];
      return h('td', {}, h('span', { class: 'tag admin', text: 'Active' }), ' ',
        h('button', { class: 'adm-btn danger small', type: 'button', onclick: e => revertForm(e.target, [r.id], 'this adjustment'), text: 'Revert' }),
        batch.length > 1 ? [' ', h('button', { class: 'adm-btn danger small', type: 'button', onclick: e => revertForm(e.target, batch, `all ${batch.length} active adjustments in this batch`), text: 'Revert batch' })] : null);
    } },
  ].filter(Boolean), rows, { search: r => `${r.launch_slug} ${r.name || ''} ${r.reason} ${r.admin_email} ${r.batch_id || ''}`, empty: 'No adjustments yet.' });
}

function revertForm(button, ids, what) {
  const cell = button.closest('td');
  const reason = h('input', { type: 'text', placeholder: 'Reason for reverting (10+ characters)', 'aria-label': `Reason for reverting ${what}`, maxlength: '500', style: 'min-width:220px' });
  const msg = h('span', { class: 'note' });
  const go = h('button', { class: 'adm-btn danger small', type: 'button', text: ids.length > 1 ? `Confirm: revert ${ids.length}` : 'Confirm revert', onclick: async () => {
    const r = reason.value.trim();
    if (r.length < 10) { msg.textContent = ' Give a reason of at least 10 characters.'; return; }
    go.disabled = true;
    try { await api('adjustments/revert', { method: 'POST', body: { ids, reason: r } }); route(); }
    catch (err) { msg.textContent = ` ${err.message}`; go.disabled = false; }
  } });
  cell.replaceChildren(h('div', { class: 'filters' }, h('span', { class: 'note', text: `Revert ${what}? The record stays, marked reverted.` }), reason, go,
    h('button', { class: 'adm-btn ghost small', type: 'button', text: 'Cancel', onclick: () => route() }), msg));
  reason.focus();
}

const adjustState = { week: '1', category: '', q: '', selected: new Set() };
async function adjustView() {
  const [l, a] = await Promise.all([api('launches'), api('adjustments')]);
  if (adjustState.week && !l.weeks.map(String).includes(adjustState.week)) adjustState.week = l.weeks.length ? String(l.weeks[0]) : '';
  const known = new Set(l.launches.map(x => x.slug));
  for (const s of [...adjustState.selected]) if (!known.has(s)) adjustState.selected.delete(s);
  const visible = () => l.launches.filter(x => (!adjustState.week || String(x.launch_week) === adjustState.week)
    && (!adjustState.category || x.category === adjustState.category)
    && (!adjustState.q || x.name.toLowerCase().includes(adjustState.q) || x.slug.includes(adjustState.q)));
  const { form, refreshCount } = adjustForm({ launches: l.launches, getSelected: () => [...adjustState.selected] });

  const listBox = h('div');
  const drawList = () => {
    const rows = visible();
    const all = rows.length > 0 && rows.every(x => adjustState.selected.has(x.slug));
    const pickAll = h('input', { type: 'checkbox', 'aria-label': 'Select every launch shown', checked: all, onchange: e => {
      for (const x of rows) { if (e.target.checked) adjustState.selected.add(x.slug); else adjustState.selected.delete(x.slug); }
      drawList(); refreshCount();
    } });
    const box = x => h('input', { type: 'checkbox', 'aria-label': `Select ${x.name}`, checked: adjustState.selected.has(x.slug), onchange: e => {
      if (e.target.checked) adjustState.selected.add(x.slug); else adjustState.selected.delete(x.slug);
      drawList(); refreshCount();
    } });
    listBox.replaceChildren(table([
      { key: 'pick', label: pickAll, nosort: true, render: x => h('td', { class: 'pick' }, box(x)) },
      { key: 'name', label: 'Launch', render: x => h('td', {}, h('a', { href: `#launch/${x.slug}`, text: x.name })) },
      { key: 'category', label: 'Category', render: x => CATS[x.category] || x.category },
      { key: 'rank', label: 'Public rank', num: true, render: x => (x.status === 'upcoming' ? '—' : `${x.tied ? '=' : ''}${x.rank}`) },
      { key: 'votes', label: 'Visitor votes', num: true, render: x => fmt(x.votes) },
      { key: 'adjustment', label: 'Adjustment', num: true, render: x => h('td', { class: `num ${x.adjustment > 0 ? 'pos' : x.adjustment < 0 ? 'neg' : ''}`, text: x.adjustment ? signed(x.adjustment) : '—' }) },
      { key: 'adjusted', label: 'Combined', num: true, render: x => h('td', { class: 'num' }, h('b', { text: fmt(x.adjusted) })) },
    ], rows, { empty: 'No launches match.' }));
  };
  drawList();

  const week = h('select', { 'aria-label': 'Launch week', onchange: e => { adjustState.week = e.target.value; drawList(); } },
    h('option', { value: '', text: 'All weeks' }), l.weeks.map(w => h('option', { value: String(w), selected: String(w) === adjustState.week, text: `Week ${w}` })));
  const cat = h('select', { 'aria-label': 'Category', onchange: e => { adjustState.category = e.target.value; drawList(); } },
    h('option', { value: '', text: 'All categories' }), Object.entries(l.categories).map(([k, v]) => h('option', { value: k, selected: k === adjustState.category, text: v })));
  const search = h('input', { type: 'search', placeholder: 'Search by tool name', 'aria-label': 'Search by tool name', value: adjustState.q,
    oninput: e => { adjustState.q = e.target.value.trim().toLowerCase().slice(0, 80); drawList(); } });
  const clear = h('button', { class: 'adm-btn ghost small', type: 'button', text: 'Clear selection', onclick: () => { adjustState.selected.clear(); drawList(); refreshCount(); } });

  setView(
    h('div', { class: 'callout', text: 'Administrative adjustments are stored apart from visitor votes, labeled, and listed in the audit log under your name. They never change a visitor vote or the public leaderboard, which counts visitor votes only.' }),
    panel('1. Choose launches', [h('div', { class: 'filters', style: 'margin-bottom:12px' }, week, cat, search, clear), listBox]),
    panel('2. Amount, reason and review', form),
    panel('Adjustment history', historyTable(a.adjustments)),
  );
}

// "Did this work for you?" notes (lib/feedback.js): a note shows on its tool page only once it is approved here
const feedbackState = { status: 'new' };
async function feedbackView() {
  const d = await api(`feedback?status=${feedbackState.status}`);
  const pick = h('select', { 'aria-label': 'Which notes', onchange: e => { feedbackState.status = e.target.value; route(); } },
    [['new', 'Waiting for review'], ['approved', 'Approved (shown)'], ['hidden', 'Hidden']].map(([v, t]) => h('option', { value: v, selected: v === d.status, text: t })));
  const act = (r, status, text, cls = 'ghost') => h('button', { class: `adm-btn ${cls} small`, type: 'button', text, onclick: async e => {
    e.target.disabled = true;
    try { await api('feedback/status', { method: 'POST', body: { id: r.id, status } }); route(); }
    catch (err) { e.target.disabled = false; e.target.closest('td').append(h('span', { class: 'note', text: ` ${err.message}` })); }
  } });
  const notes = table([
    { key: 'updated_at', label: 'When', render: r => timeCell(r.updated_at) },
    { key: 'slug', label: 'Tool', render: r => h('td', {}, h('a', { href: `/tool/${encodeURIComponent(r.slug)}/`, target: '_blank', rel: 'noopener', text: r.slug })) },
    { key: 'outcome', label: 'Answer', render: r => (r.outcome === 'worked' ? 'Got it working' : 'Got stuck') },
    { key: 'note', label: 'Note', wrap: true },
    { key: 'actions', label: '', nosort: true, render: r => h('td', {},
      r.status !== 'approved' ? act(r, 'approved', 'Approve', '') : null, ' ',
      r.status !== 'hidden' ? act(r, 'hidden', 'Hide', 'danger') : null) },
  ], d.notes, { search: r => `${r.slug} ${r.note}`, empty: 'No notes here.' });
  const tools = table([
    { key: 'slug', label: 'Tool', render: r => h('td', {}, h('a', { href: `/tool/${encodeURIComponent(r.slug)}/`, target: '_blank', rel: 'noopener', text: r.slug })) },
    { key: 'worked', label: 'Got it working', num: true, render: r => fmt(r.worked) },
    { key: 'stuck', label: 'Got stuck', num: true, render: r => fmt(r.stuck) },
    { key: 'waiting', label: 'Notes waiting', num: true, render: r => fmt(r.waiting) },
  ], d.tools, { search: r => r.slug, empty: 'No answers yet.' });
  setView(
    d.missing ? h('div', { class: 'adm-error', role: 'alert', text: 'The tool_feedback table is not in the database yet. Run npm run db:migrate:remote.' }) : null,
    h('div', { class: 'callout', text: 'A note shows on its tool page only after you approve it. Approve notes that help someone set the tool up; hide anything else. Every change is in the audit log.' }),
    panel('Notes', notes, h('div', { class: 'filters' }, pick)),
    panel('Answers per tool', tools),
  );
}

// Searches on /tools/ that found no exact match (lib/search-misses.js): what people look for that the list doesn't cover yet
async function searchesView() {
  const d = await api('searches');
  const terms = table([
    { key: 'term', label: 'Search', wrap: true, render: r => h('td', {}, h('a', { href: `/tools/?q=${encodeURIComponent(r.term)}`, target: '_blank', rel: 'noopener', text: r.term })) },
    { key: 'searches', label: 'Searches', num: true, render: r => fmt(r.searches) },
    { key: 'nothing', label: 'Result', render: r => (r.nothing ? 'Nothing found' : 'Only close matches') },
    { key: 'last_day', label: 'Last searched' },
  ], d.terms, { search: r => r.term, empty: 'No searches yet.' });
  setView(
    d.missing ? h('div', { class: 'adm-error', role: 'alert', text: 'The search_misses table is not in the database yet. Run Actions -> Database upgrade (apply).' }) : null,
    h('div', { class: 'callout', text: 'The last 30 days of searches on /tools/ that found no exact match, most searched first. Only the words are kept (never anything that looks like an email, link or long number), with no data about the person; rows go after 90 days. A popular search here is a tool worth adding.' }),
    panel('Searches not found', terms),
  );
}

// Maker sharing (lib/share-tracking.js): per launch, visits from each place and the websites that show its live badge, last 30 days
async function sharesView() {
  const d = await api('shares');
  const MAIN = ['x', 'linkedin', 'reddit'];
  const n = (o, k) => o[k] || 0;
  const others = r => Object.entries(r.visits).filter(([k]) => !MAIN.includes(k)).sort((a, b) => b[1] - a[1]);
  const list = pairs => pairs.map(([k, v]) => `${k} (${fmt(v)})`).join(', ') || '—';
  const rows = d.launches.map(r => ({ ...r, x: n(r.visits, 'x'), linkedin: n(r.visits, 'linkedin'), reddit: n(r.visits, 'reddit'), badge_sites: Object.keys(r.badges).length }));
  const t = table([
    { key: 'name', label: 'Launch', wrap: true, render: r => h('td', {}, h('a', { href: `/launch/${encodeURIComponent(r.slug)}/`, target: '_blank', rel: 'noopener', text: r.name })) },
    { key: 'week', label: 'Week', num: true, render: r => (r.week ? fmt(r.week) : '—') },
    { key: 'x', label: 'From X', num: true, render: r => fmt(r.x) },
    { key: 'linkedin', label: 'From LinkedIn', num: true, render: r => fmt(r.linkedin) },
    { key: 'reddit', label: 'From Reddit', num: true, render: r => fmt(r.reddit) },
    { key: 'other', label: 'From elsewhere', wrap: true, render: r => list(others(r)) },
    { key: 'badge_sites', label: 'Live badge shown on', wrap: true, render: r => list(Object.entries(r.badges).sort((a, b) => b[1] - a[1])) },
    { key: 'last_day', label: 'Last seen' },
  ], rows, { search: r => `${r.name} ${r.slug}`, empty: 'Nothing counted yet.' });
  setView(
    d.missing ? h('div', { class: 'adm-error', role: 'alert', text: 'The share_counts table is not in the database yet. Run Actions -> Database upgrade (apply).' }) : null,
    h('div', { class: 'callout', text: 'The last 30 days. "From X" counts visits to the launch page from X, including clicks on the kit\'s ready-to-post text (it carries ?via=x). "Live badge shown on" lists the websites that loaded the badge; "github" means a README. Only site names are kept, never anything about the person. Many phone apps send no referrer, so a missing count does not prove a maker did not share.' }),
    panel('Maker sharing', t),
  );
}

// Submissions and launch slots (lib/slots.js): badge first, then oldest. Change the status, the week or the note to the maker, then Save.
// The maker sees all three on their private status page; nothing is emailed from here (maker emails are written by hand).
const subsState = { status: '' };
async function submissionsView() {
  const d = await api(`submissions${subsState.status ? `?status=${subsState.status}` : ''}`);
  const pick = h('select', { 'aria-label': 'Which submissions', onchange: e => { subsState.status = e.target.value; route(); } },
    h('option', { value: '', selected: !subsState.status, text: 'Open (in review, fact-check, needs changes, confirmed)' }),
    Object.entries(d.statuses).map(([v, s]) => h('option', { value: v, selected: v === subsState.status, text: s.label })));
  const weekLabel = w => `Week ${w.week} · ${w.label} · ${w.full ? 'full' : `${w.left} left`}`;
  const row = r => {
    const status = h('select', { 'aria-label': `Status of ${r.tool_name}` }, Object.entries(d.statuses).map(([v, s]) => h('option', { value: v, selected: v === r.status, text: s.label })));
    const week = h('select', { 'aria-label': `Week of ${r.tool_name}` }, h('option', { value: '', text: 'No week' }),
      r.week_date && !d.weeks.some(w => w.date === r.week_date) ? h('option', { value: r.week_date, selected: true, text: `Week ${r.week} (closed)` }) : null,
      d.weeks.map(w => h('option', { value: w.date, selected: w.date === r.week_date, disabled: w.full && w.date !== r.week_date, text: weekLabel(w) })));
    const note = h('textarea', { rows: 2, maxlength: 500, 'aria-label': `Note to the maker of ${r.tool_name}`, placeholder: 'Note shown to the maker (optional)' });
    note.value = r.review_note || '';
    const out = h('span', { class: 'note' });
    const save = h('button', { class: 'adm-btn small', type: 'button', text: 'Save', onclick: async () => {
      save.disabled = true; out.textContent = '';
      try { await api('submissions/update', { method: 'POST', body: { id: r.id, status: status.value, week_date: week.value, note: note.value } }); out.textContent = ' Saved'; }
      catch (err) { out.textContent = ` ${err.message}`; }
      save.disabled = false;
    } });
    return h('tr', {},
      timeCell(r.created_at),
      h('td', { class: 'wrap' }, h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', text: r.tool_name }), h('br'), h('small', { text: `${r.free_kind || '?'} · card ${r.card_required || '?'} · paid ${r.paid_level || '?'}` }), r.maker_story ? h('details', {}, h('summary', { text: 'Why they built it' }), h('p', { text: r.maker_story })) : null),
      h('td', { class: 'wrap' }, r.maker_name, h('br'), h('a', { href: `mailto:${r.email}`, text: r.email })),
      h('td', {}, r.badge_url ? h('a', { href: r.badge_url, target: '_blank', rel: 'noopener noreferrer', text: 'Badge ✓' }) : '—'),
      h('td', {}, status), h('td', {}, week), h('td', { class: 'wrap' }, note), h('td', {}, save, out));
  };
  const head = ['Sent', 'Tool', 'Maker', 'Badge', 'Status', 'Week', 'Note to maker', ''].map(t => h('th', { text: t }));
  const body = d.submissions.length ? d.submissions.map(row) : [h('tr', {}, h('td', { colspan: 8, text: 'No submissions here.' }))];
  const weeks = h('div', { class: 'adm-cards' }, d.weeks.map(w => stat(`Week ${w.week}`, w.full ? 'Full' : `${w.left} left`, `${w.label} · ${w.taken} taken`)));
  setView(
    d.missing ? h('div', { class: 'adm-error', role: 'alert', text: 'The launch-slot columns are not in the database yet. Run npm run db:migrate:remote.' }) : null,
    h('div', { class: 'callout', text: 'Badge makers come first, then oldest. Every tool still needs its facts checked against the official docs before you confirm it. The maker sees the status, week and note on their private status page. Every change is in the audit log.' }),
    panel('Launch weeks', weeks),
    panel('Submissions', h('div', { class: 'tbl-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, head)), h('tbody', {}, body))), h('div', { class: 'filters' }, pick)),
  );
}

async function auditView() {
  const d = await api('audit?limit=500');
  setView(panel('Audit log (append-only)', activityTable(d.entries)));
}


// ---- Today (#today): one list of what needs you, the launch clock, the last deploy ----

async function todayView() {
  const d = await api('today');
  const w = d.week;
  const clock = !w ? '—' : w.closed ? 'Closed' : w.open ? `Closes in ${left(w.closes_at - d.now)}` : `Opens in ${left(w.opens_at - d.now)}`;
  const dep = d.deploy;
  const depText = !d.github ? 'GitHub unreachable' : !dep ? '—' : dep.status !== 'completed' ? 'Running' : dep.conclusion === 'success' ? 'Live ✓' : 'Failed';
  const list = d.todo.length
    ? h('ul', { class: 'today-list' }, d.todo.map(t => h('li', { class: `today-${t.level}` },
        h('a', { href: t.href, ...(t.external ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, t.n > 1 || !t.external ? h('b', { text: `${fmt(t.n)} ` }) : null, t.label))))
    : h('p', { class: 'today-clear', text: d.github ? 'All clear. Nothing needs you right now. ✨' : 'Nothing on the site needs you right now (GitHub not checked).' });
  setView(
    h('div', { class: 'adm-cards' },
      stat(w ? `Launch Week ${w.week}` : 'Launch Week', clock, w && w.open && !w.closed ? 'Voting open' : ''),
      stat('Things for you', fmt(d.todo.length), d.todo.length ? 'below' : d.github ? 'all clear' : 'GitHub not checked'),
      stat('Last deploy', depText, dep ? when(dep.at) : ''),
      d.submissions ? stat('Submissions a day', fmt(d.submissions.per_day_7), `last 7 days: ${fmt(d.submissions.d7)} (${fmt(d.submissions.picked7)} picked a week) · 30-day average ${fmt(d.submissions.per_day_30)} a day`) : null,
      stat('Makers linking back', d.backlinks ? `${fmt(d.backlinks.linking)} of ${fmt(d.backlinks.checked)}` : '—', [d.backlinks ? `weekly check, ${when(d.backlinks.at)}` : 'weekly check not found', d.badge_sites == null ? '' : `live badge seen on ${fmt(d.badge_sites)} ${d.badge_sites === 1 ? 'site' : 'sites'} (30 days)`].filter(Boolean).join(' · ')),
      stat('Price-change alerts', d.alerts ? fmt(d.alerts.active) : '—', d.alerts ? `confirmed sign-ups · ${fmt(d.alerts.pending)} waiting to confirm` : 'run Database upgrade (apply) to switch on'),
      stat('Announcement bar', d.announcement ? 'On' : 'Off', d.announcement ? d.announcement.slice(0, 60) : 'Site switches')),
    panel('Needs you', list),
    d.github ? null : h('p', { class: 'note', text: 'GitHub could not be reached just now, so issues and the deploy are missing. Try again in a few minutes.' }),
  );
}

// ---- Launch Week board (#week): this week's launches with their public rank, a one-tap Hide, and the next weeks' slots ----

const left = ms => {
  if (ms <= 0) return 'now';
  const d = Math.floor(ms / 86400000), hr = Math.floor(ms / 3600000) % 24, m = Math.floor(ms / 60000) % 60;
  return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m}m` : `${m}m`;
};
const at = ms => new Date(ms).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

// Asks for a reason, then hides or shows a launch (POST /api/admin/site/hide|unhide)
function hideButton(l, after) {
  const hide = !l.hidden;
  return h('button', { class: `adm-btn small ${hide ? 'danger' : 'ghost'}`, type: 'button', text: hide ? 'Hide' : 'Unhide', onclick: async e => {
    const reason = prompt(hide
      ? `Hide "${l.name}" from the whole site now? Its page, lists, ranking and voting go away within a minute. Votes are kept.\n\nWhy? (shown only in the audit log)`
      : `Put "${l.name}" back on the site?\n\nWhy? (shown only in the audit log)`);
    if (reason === null) return;
    e.target.disabled = true;
    try { await api(hide ? 'site/hide' : 'site/unhide', { method: 'POST', body: { slug: l.slug, reason } }); after(); }
    catch (err) { alert(err.message); e.target.disabled = false; }
  } });
}

// "You're live" and "final results" emails, only to makers who ticked the box (lib/maker-updates.js). Shows who first, then sends once.
function updatesBox(c) {
  const out = h('div', { class: 'out' });
  const go = kind => async e => {
    const btn = e.target; btn.disabled = true; out.replaceChildren();
    try {
      const p = await api(`updates?kind=${kind}`);
      if (!p.tools.length) { say(out, 'ok', `Nobody is waiting for this email${p.unmatched.length ? ` (not matched to a launch: ${p.unmatched.join(', ')})` : ''}.`); btn.disabled = false; return; }
      if (!confirm(`Send the "${kind === 'live' ? 'you are live' : 'final results'}" email to the makers of: ${p.tools.join(', ')}?\n\nEach maker gets it once. They asked for it, and it links where to stop.`)) { btn.disabled = false; return; }
      const r = await api('updates/send', { method: 'POST', body: { kind } });
      say(out, r.failed ? 'err' : 'ok', `Sent ${r.sent}${r.failed ? `, ${r.failed} failed (try again)` : ''}${r.left ? `, ${r.left} left: press again` : ''}.`);
    } catch (err) { say(out, 'err', err.message); }
    btn.disabled = false;
  };
  return h('div', {},
    h('p', { class: 'note', text: 'Only makers who asked for launch emails get these, each one once, with a link to stop them. You see who before anything is sent.' }),
    h('button', { class: 'adm-btn small', type: 'button', disabled: !c.open || c.closed, text: 'Send "you\'re live"', onclick: go('live') }), ' ',
    h('button', { class: 'adm-btn small', type: 'button', text: 'Send "final results" (last closed week)', onclick: go('results') }), out);
}

async function weekView() {
  const d = await api('week');
  const c = d.current;
  const parts = [];
  if (c) {
    const state = c.closed ? 'closed' : c.open ? 'open' : 'upcoming';
    const clock = c.closed ? `Closed ${at(c.closes_at)}` : c.open ? `Closes in ${left(c.closes_at - d.now)} · ${at(c.closes_at)}` : `Opens in ${left(c.opens_at - d.now)} · ${at(c.opens_at)}`;
    const shown = c.launches.filter(l => !l.hidden);
    parts.push(h('div', { class: 'adm-cards' },
      stat(`Launch Week ${c.week}`, state === 'open' ? 'Voting open' : state === 'closed' ? 'Closed' : 'Upcoming', clock),
      stat('Launches', fmt(shown.length), c.launches.length > shown.length ? `${c.launches.length - shown.length} hidden` : 'none hidden'),
      stat('Upvotes', fmt(shown.reduce((n, l) => n + l.votes, 0)), 'from visitors, this week')));
    const rows = [...c.launches].sort((a, b) => a.category.localeCompare(b.category) || (a.rank || 99) - (b.rank || 99));
    const t = h('div', { class: 'tbl-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, ['Launch', 'Audience', 'Rank', 'Upvotes', ''].map(x => h('th', { text: x })))),
      h('tbody', {}, rows.length ? rows.map(l => h('tr', { class: l.hidden ? 'is-hidden' : null },
        h('td', { class: 'wrap' }, h('a', { href: `#launch/${encodeURIComponent(l.slug)}`, text: l.name }), l.hidden ? [' ', h('span', { class: 'tag bad', text: 'Hidden' })] : null),
        h('td', { text: CATS[l.category] || l.category }),
        h('td', { class: 'num', text: l.hidden ? '—' : l.rank ? `#${l.rank}${l.tied ? ' (tie)' : ''}` : '—' }),
        h('td', { class: 'num', text: fmt(l.votes) }),
        h('td', {}, h('a', { class: 'adm-btn small ghost', href: `/launch/${encodeURIComponent(l.slug)}/`, target: '_blank', rel: 'noopener', text: 'View' }), ' ', hideButton(l, () => route())),
      )) : [h('tr', {}, h('td', { colspan: 5, text: 'No launches in this week.' }))])));
    parts.push(panel(`Launch Week ${c.week} · ${c.launch_date}`, t));
    parts.push(panel('Launch emails to makers who asked', updatesBox(c)));
  }
  const draftBox = h('div', { class: 'draft-box', hidden: true });
  const showDraft = async r => {
    draftBox.hidden = false; draftBox.replaceChildren(loading('Drafting…'));
    try {
      const dr = await api(`submissions/${r.id}/draft`);
      const json = JSON.stringify(dr.entry, null, 2);
      const copy = h('button', { class: 'adm-btn small', type: 'button', text: 'Copy entry', onclick: async () => { try { await navigator.clipboard.writeText(json); copy.textContent = 'Copied'; } catch { copy.textContent = 'Select and copy'; } } });
      draftBox.replaceChildren(
        h('h3', { text: `Draft launch entry: ${r.tool_name}` }),
        h('p', { class: 'note', text: 'A starting point for data/launches.json, never a launch by itself: the launch goes live once this entry, with its facts checked against the official docs, is merged. The maker\'s email is never copied in.' }),
        dr.todo.length ? h('ul', { class: 'todo' }, dr.todo.map(x => h('li', { text: x }))) : null,
        h('pre', { class: 'draft-json', text: json }), copy,
        ' ', h('button', { class: 'adm-btn small ghost', type: 'button', text: 'Close', onclick: () => { draftBox.hidden = true; } }));
      draftBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) { draftBox.replaceChildren(errorBox(err.message)); }
  };
  const weeks = d.weeks.map(w => h('section', { class: 'week-slot' },
    h('header', {}, h('b', { text: `Week ${w.week}` }), h('span', { class: 'note', text: ` ${w.label}` }),
      h('span', { class: `tag ${w.full ? 'bad' : w.left <= 5 ? 'warn' : 'ok'}`, text: w.full ? 'Full' : `${w.left} of ${w.taken + w.left} free` })),
    h('p', { class: 'note', text: `${w.scheduled} scheduled in the repository · ${w.submissions.length} booked from submissions` }),
    w.submissions.length ? h('ul', { class: 'slot-list' }, w.submissions.map(r => h('li', {},
      h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', text: r.tool_name }), ' ',
      h('span', { class: `tag ${r.status === 'confirmed' ? 'ok' : r.status === 'needs_changes' ? 'warn' : ''}`, text: (d.statuses[r.status] || {}).label || r.status }),
      r.badge_url ? h('span', { class: 'tag ok', text: 'Badge' }) : null, ' ',
      h('button', { class: 'adm-btn small ghost', type: 'button', text: 'Draft entry', onclick: () => showDraft(r) })))) : null));
  setView(
    h('div', { class: 'callout', text: 'Hide takes a launch off the whole site within a minute (its page, the lists, the ranking, voting, feeds and sitemap) and keeps every vote; Unhide puts it back. Change a submission\'s status or week under Submissions. Results go final when voting closes on Sunday night, and on Monday morning the Close week workflow opens the pull request that adds the week to /tools/.' }),
    ...parts,
    panel('Next weeks', h('div', { class: 'week-grid' }, weeks), h('a', { class: 'adm-btn small ghost', href: '#submissions', text: 'Open submissions' })),
    draftBox,
  );
}

// ---- Site switches (#site): the announcement bar, form switches and hidden launches (lib/site-settings.js) ----

async function siteView() {
  const d = await api('site');
  const s = d.settings;
  const by = key => (d.meta[key] ? `Last changed ${when(d.meta[key].at)} by ${d.meta[key].by}` : 'Never changed');
  // announcement
  const a = s.announcement;
  const on = h('input', { type: 'checkbox', checked: a.on, id: 'an-on' });
  const label = h('input', { type: 'text', maxlength: d.limits.label, placeholder: 'Tag, like LIVE NOW', 'aria-label': 'Tag' });
  const text = h('input', { type: 'text', maxlength: d.limits.text, placeholder: 'Week 6 is live: upvote the free tools you like', 'aria-label': 'Message' });
  const link = h('input', { type: 'text', maxlength: 300, placeholder: '/launches/ or https://…', 'aria-label': 'Link' });
  label.value = a.label; text.value = a.text; link.value = a.link;
  const preview = h('div', { class: 'an-preview' });
  const draw = () => preview.replaceChildren(
    label.value.trim() ? h('span', { class: 'an-tag', text: label.value.trim() }) : null,
    h('span', { text: text.value.trim() || 'Your message' }),
    link.value.trim() ? h('span', { class: 'an-go', text: 'See more →' }) : null);
  for (const el of [label, text, link]) el.addEventListener('input', draw);
  draw();
  const out = h('div', { class: 'out' });
  const save = h('button', { class: 'adm-btn', type: 'button', text: 'Save announcement', onclick: async () => {
    save.disabled = true;
    try { await api('site/announcement', { method: 'POST', body: { on: on.checked, label: label.value, text: text.value, link: link.value } }); say(out, 'ok', on.checked ? 'Saved. The bar shows on every page within a few minutes.' : 'Saved. The bar is off.'); }
    catch (err) { say(out, 'err', err.message); }
    save.disabled = false;
  } });
  const announce = panel('Announcement bar', h('div', { class: 'form' },
    h('label', { class: 'switch-row', for: 'an-on' }, on, h('span', { text: 'Show the bar at the top of every page' })),
    h('div', { class: 'field' }, h('span', { text: 'Tag (optional)' }), label),
    h('div', { class: 'field' }, h('span', { text: 'Message' }), text),
    h('div', { class: 'field' }, h('span', { text: 'Link (optional)' }), link),
    h('div', { class: 'field' }, h('span', { text: 'Preview' }), preview),
    save, out, h('p', { class: 'note', text: by('announcement') })));
  // switches
  const sw = Object.entries(d.switches).map(([key, info]) => {
    const live = s.switches[key];
    const msg = h('span', { class: 'note' });
    const btn = h('button', { class: `adm-btn small ${live ? 'danger' : ''}`, type: 'button', text: live ? 'Pause' : 'Turn back on', onclick: async () => {
      if (live && !confirm(`Pause ${info.label.toLowerCase()} for every visitor now?\n\nThey will see: "${info.off}"`)) return;
      btn.disabled = true;
      try { await api('site/switch', { method: 'POST', body: { key, on: !live } }); route(); }
      catch (err) { msg.textContent = ` ${err.message}`; btn.disabled = false; }
    } });
    return h('div', { class: 'switch-item' },
      h('div', { class: 'switch-head' }, h('b', { text: info.label }), h('span', { class: `tag ${live ? 'ok' : 'bad'}`, text: live ? 'On' : 'Paused' }), btn, msg),
      h('small', { class: 'note', text: `When paused, visitors see: "${info.off}"` }));
  });
  const switches = panel('Forms and voting', h('div', {}, h('div', { class: 'switch-list' }, sw), h('p', { class: 'note', text: `${by('switches')}. A change reaches every visitor within a minute.` })));
  // hidden launches
  const hiddenRows = s.hidden.map(x => h('tr', {},
    h('td', {}, h('a', { href: `#launch/${encodeURIComponent(x.slug)}`, text: x.slug })),
    h('td', { class: 'wrap', text: x.reason }), timeCell(x.at), h('td', { text: x.by }),
    h('td', {}, hideButton({ slug: x.slug, name: x.slug, hidden: true }, () => route()))));
  const hidden = panel('Hidden launches', s.hidden.length
    ? h('div', { class: 'tbl-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Launch', 'Reason', 'Hidden', 'By', ''].map(x => h('th', { text: x })))), h('tbody', {}, hiddenRows)))
    : h('p', { class: 'note', text: 'None. Hide a launch from the Launch Week board or its own page here.' }));
  setView(
    d.missing ? h('div', { class: 'adm-error', role: 'alert', text: 'The site_settings table is not in the database yet, so nothing here can be saved. Run Actions -> Database upgrade (apply). Until then everything stays on.' }) : null,
    h('div', { class: 'callout', text: 'Changes here go live without a deploy: on the site within a minute, the announcement within a few minutes (browsers keep it briefly). Every change is in the audit log.' }),
    announce, switches, hidden,
  );
}

// ---- router ----

async function claimsView() {
  const d = await api('claims');
  const row = r => {
    const out = h('span', { class: 'note' });
    const next = r.status === 'verified' ? 'revoked' : 'verified';
    const btn = h('button', { class: 'adm-btn small', type: 'button', text: r.status === 'verified' ? 'Revoke' : 'Restore', onclick: async () => {
      btn.disabled = true; out.textContent = '';
      try { await api('claims/update', { method: 'POST', body: { id: r.id, status: next } }); out.textContent = ` ${next === 'revoked' ? 'Revoked' : 'Restored'}`; }
      catch (err) { out.textContent = ` ${err.message}`; btn.disabled = false; }
    } });
    return h('tr', {},
      timeCell(r.created_at),
      h('td', { class: 'wrap' }, h('a', { href: `/tool/${encodeURIComponent(r.slug)}/`, target: '_blank', rel: 'noopener', text: r.slug })),
      h('td', { class: 'wrap' }, h('a', { href: `mailto:${r.email}`, text: r.email })),
      h('td', { class: 'wrap' }, r.source_url ? h('a', { href: r.source_url, target: '_blank', rel: 'noopener noreferrer', text: 'Where the link is' }) : '—'),
      h('td', { class: 'wrap' }, r.note || '—'),
      h('td', { text: r.status }), h('td', {}, btn, out));
  };
  const head = ['Claimed', 'Tool', 'Maker email', 'Badge', 'Change asked for', 'Status', ''].map(t => h('th', { text: t }));
  const body = d.claims.length ? d.claims.map(row) : [h('tr', {}, h('td', { colspan: 7, text: 'No claims yet.' }))];
  setView(
    d.missing ? h('div', { class: 'adm-error', role: 'alert', text: 'The claims table is not in the database yet. Run npm run db:migrate:remote.' }) : null,
    h('div', { class: 'callout', text: 'A claim is verified when the tool\'s own site or README links to its OpenOrbia page. The tool page then shows Verified maker. Check any change asked for against the official docs before you edit the listing. Every revoke is in the audit log.' }),
    panel('Maker claims', h('div', { class: 'tbl-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, head)), h('tbody', {}, body)))),
  );
}

async function helpView() {
  const d = await api('help');
  const row = r => {
    const out = h('span', { class: 'note' });
    const next = r.status === 'new' ? 'answered' : 'new';
    const btn = h('button', { class: 'adm-btn small', type: 'button', text: r.status === 'new' ? 'Mark answered' : 'Mark new', onclick: async () => {
      btn.disabled = true; out.textContent = '';
      try { await api('help/update', { method: 'POST', body: { id: r.id, status: next } }); out.textContent = ` ${next === 'answered' ? 'Answered' : 'Back to new'}`; }
      catch (err) { out.textContent = ` ${err.message}`; btn.disabled = false; }
    } });
    return h('tr', {},
      timeCell(r.created_at),
      h('td', { class: 'wrap' }, r.message),
      h('td', { class: 'wrap' }, h('a', { href: `mailto:${r.email}?subject=${encodeURIComponent('Re: your question to OpenOrbia')}`, text: r.email })),
      h('td', { class: 'wrap', text: r.page || '—' }),
      h('td', { text: r.status }), h('td', {}, btn, out));
  };
  const head = ['Sent', 'Question', 'Reply to', 'Page', 'Status', ''].map(t => h('th', { text: t }));
  const body = d.messages.length ? d.messages.map(row) : [h('tr', {}, h('td', { colspan: 6, text: 'No messages yet.' }))];
  setView(
    d.missing ? h('div', { class: 'adm-error', role: 'alert', text: 'The help_messages table is not in the database yet. Run npm run db:migrate:remote.' }) : null,
    h('div', { class: 'callout', text: 'Questions from the "Need help?" bubble on maker pages. Each one is also in the hello@ inbox, where Reply goes straight to the maker. Mark it answered once you have replied.' }),
    panel('Help messages', h('div', { class: 'tbl-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, head)), h('tbody', {}, body)))),
  );
}

const ROUTES = { today: todayView, adjust: adjustView, overview: overviewView, week: weekView, site: siteView, launches: launchesView, votes: votesView, analytics: analyticsView, feedback: feedbackView, searches: searchesView, shares: sharesView, submissions: submissionsView, claims: claimsView, help: helpView, audit: auditView };
const TITLES = { today: 'Today', overview: 'Overview', week: 'Launch Week', site: 'Site switches', launches: 'Launches', votes: 'Vote records', analytics: 'Voting analytics', feedback: 'Feedback notes', searches: 'Searches not found', shares: 'Maker sharing', submissions: 'Submissions', claims: 'Maker claims', help: 'Help messages', audit: 'Audit log', launch: 'Launch', adjust: 'Adjust votes' };

let seq = 0;
async function route(opts = {}) {
  const hash = location.hash.replace(/^#/, '') || 'today';
  const [path] = hash.split('?');
  const [name, arg] = path.split('/');
  const key = (ROUTES[name] || name === 'launch') ? name : 'today';
  for (const a of document.querySelectorAll('[data-nav]')) {
    if (a.dataset.nav === (key === 'launch' ? 'launches' : key)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  titleEl.textContent = TITLES[key];
  document.title = `${TITLES[key]} | OpenOrbia Admin`;
  app.classList.remove('nav-open');
  const mine = ++seq;
  if (!opts.keepFocus) setView(loading());
  try {
    if (key === 'launch') await launchView(decodeURIComponent(arg || ''));
    else await ROUTES[key]();
    if (opts.keepFocus) { const el = view.querySelector(`[data-focus="${opts.keepFocus}"]`); if (el) { el.focus(); const v = el.value; el.value = ''; el.value = v; } }
  } catch (err) {
    if (mine === seq) setView(errorBox(err.message || 'Something went wrong.', () => route()));
  }
}
window.addEventListener('hashchange', () => route());

// ---- theme and mobile menu ----

const root = document.documentElement;
try { const saved = localStorage.getItem('oo-admin-theme'); if (saved === 'light' || saved === 'dark') root.dataset.theme = saved; } catch { /* storage blocked */ }
const themeBtn = document.getElementById('adm-theme');
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : !matchMedia('(prefers-color-scheme: light)').matches);
const label = () => { themeBtn.textContent = isDark() ? 'Light mode' : 'Dark mode'; };
themeBtn.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  try { localStorage.setItem('oo-admin-theme', root.dataset.theme); } catch { /* storage blocked */ }
  label();
});
label();
const burger = document.getElementById('adm-burger');
burger.addEventListener('click', () => { const open = app.classList.toggle('nav-open'); burger.setAttribute('aria-expanded', String(open)); });

route();
