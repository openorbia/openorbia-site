// /tools/: every tool on the Launch List on one search-first page (added 2026-12-01, the founder's request from a reference
// screenshot: a centered hero, one big search, quick filter chips, then a grid of tool cards). The homepage keeps its own 3D hero.
//
// It filters on the server with the Launch List's own rules (public/assets/launch-filters.js), so it needs no script and the same
// address always shows the same tools. One difference from the Launch List: it shows every listed tool by default, with the ones
// that need a paid service labeled; "Runs free" is a chip.

import { esc, categoryName } from './html.js';
import { layout } from './layout.js';
import { logo } from './pages.js';
import { ROWS, TOOLS, FOR_OPTIONS, slugOf } from '../public/assets/tools.js';
import { parseFilters, filterQuery, matchesRow, SETUP_FILTERS } from '../public/assets/launch-filters.js';
import { needsPaidService, formatChecked } from '../public/assets/facts.js';

export const TOOLS_PATH = '/tools/';

// the page's own state: the Launch List's filters, except that "free" is off unless asked for (?free=1)
export function toolsState(search = '') {
  const state = parseFilters(search);
  state.free = new URLSearchParams(search).get('free') === '1';
  return state;
}
const href = state => { const q = filterQuery({ ...state, free: true }); const p = new URLSearchParams(q); if (state.free) p.set('free', '1'); const s = p.toString(); return TOOLS_PATH + (s ? `?${s}` : ''); };

export function toolsMatching(state) {
  const slugs = new Set(ROWS.filter(r => matchesRow(r, state)).map(r => slugOf(r[0])));
  return TOOLS.filter(t => slugs.has(t.slug));
}

// The chips: who it is for, then how it runs. Each is a link that sets one filter (and keeps the search words); the active one is marked.
function chips(state) {
  const base = { ...state, for: 'all', setup: '', local: false, os: false, free: false };
  const items = [
    ['All tools', base, state.for === 'all' && !state.setup && !state.local && !state.os && !state.free],
    ...Object.entries(FOR_OPTIONS).map(([k, label]) => [label, { ...base, for: k }, state.for === k]),
    ...Object.entries(SETUP_FILTERS).map(([k, label]) => [label, { ...base, setup: k }, state.setup === k]),
    ['Works with local AI', { ...base, local: true }, state.local],
    ['Open source', { ...base, os: true }, state.os],
    ['Runs free', { ...base, free: true }, state.free],
  ];
  return `<nav class="tp-chips" aria-label="Filter the tools">${items.map(([label, s, on]) => `<a class="tp-chip${on ? ' on' : ''}" href="${esc(href(s))}"${on ? ' aria-current="true"' : ''}>${esc(label)}</a>`).join('')}</nav>`;
}

function card(t) {
  const f = t.facts || {}, checked = formatChecked(f.lastChecked);
  const tags = [
    needsPaidService(f) ? '<span class="tg paid">Needs paid service</span>' : '<span class="tg free">Free</span>',
    f.cardRequired === 'no' ? '<span class="tg">No card</span>' : '',
    t.localAI ? '<span class="tg loc">Local AI</span>' : '',
    t.badge === 'os' ? '<span class="tg os">Open source</span>' : '',
  ].join('');
  return `<li class="tp-card">
    <a class="tp-go" href="/tool/${esc(t.slug)}/" aria-label="${esc(t.name)}: see the tool page"><span aria-hidden="true">↗</span></a>
    <div class="tp-top">${logo(t, 44)}<div><h2><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a></h2><p class="tp-for">${esc(categoryName(t.category))}</p></div></div>
    <p class="tp-desc">${esc(t.description)}</p>
    <p class="tp-tags">${tags}</p>
    ${checked ? `<p class="tp-chk"><span aria-hidden="true">✓</span> Docs checked ${esc(checked)}</p>` : ''}
  </li>`;
}

export function renderToolsPage(search = '') {
  const state = toolsState(search), tools = toolsMatching(state);
  const keep = ['for', 'setup', 'local', 'os', 'free'].map(k => { const v = new URLSearchParams(href({ ...state, q: '' }).split('?')[1] || '').get(k); return v ? `<input type="hidden" name="${k}" value="${esc(v)}">` : ''; }).join('');
  const body = `<section class="tp-hero">
  <p class="tp-eyebrow">${TOOLS.length} free AI tools · checked against official docs · no ads</p>
  <h1>Find your free <em>AI tool</em></h1>
  <p class="tp-sub">Search every tool on OpenOrbia. Each one shows what is free, whether a card is needed, and the catch.</p>
  <form class="tp-search" action="${TOOLS_PATH}" method="get" role="search">
    <input name="q" type="search" value="${esc(state.q)}" placeholder="Find a free AI tool for transcribing meetings…" aria-label="Search free AI tools" maxlength="80" autocomplete="off">${keep}
    <button class="btn pri" type="submit">Search</button>
  </form>
</section>
${chips(state)}
<section class="tp-results" aria-labelledby="tp-h">
  <h2 id="tp-h" class="tp-count">${tools.length} ${tools.length === 1 ? 'tool' : 'tools'}${state.q ? ` for “${esc(state.q)}”` : ''}</h2>
  ${tools.length ? `<ul class="tp-grid">${tools.map(card).join('')}</ul>` : `<p class="tp-none">No tool matches yet. <a href="${TOOLS_PATH}">See all tools</a>, or <a href="/request/">tell us your task</a> and we will find a free setup.</p>`}
</section>`;
  return layout({
    title: 'Find a free AI tool: search every checked tool | OpenOrbia',
    description: `Search all ${TOOLS.length} free AI tools on OpenOrbia by task, audience or setup. Each one checked against its official docs.`,
    path: TOOLS_PATH,
    noindex: !!search && search !== '?',
    body,
  });
}

export const toolsPageResponse = ({ request } = {}) => new Response(renderToolsPage(request ? new URL(request.url).search : ''), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
