// /tools/: the site's one directory, every listed tool on one search-first page (added 2026-12-01, the founder's request from a
// reference screenshot: a centered hero, one big search, quick filter chips, then a grid of tool cards). The homepage keeps its own 3D
// hero. A tool launches on the homepage for one week of voting, then lives here for good. Since 2026-12-02 it is the only directory:
// the older Launch List (/launch-list/) redirects here with its query string (functions/launch-list/index.js), and its sort, Compare
// and Claim listing moved here.
//
// It filters and sorts on the server with the shared rules (public/assets/launch-filters.js), so it needs no script and the same
// address always shows the same tools. It shows every listed tool by default, with the ones that need a paid service labeled;
// "Runs free" is a chip (?free=1).

import { esc, categoryName } from './html.js';
import { layout } from './layout.js';
import { toolCard, claimHref } from './tool-card.js';
export { claimHref };
import { ROWS, TOOLS, FOR_OPTIONS, slugOf, isWebOnly, repoLabel } from '../public/assets/tools.js';
import { parseFilters, filterQuery, matchesRow, rowWordHits, sortRows, SORTS, SETUP_FILTERS } from '../public/assets/launch-filters.js';
import { needsPaidService, formatChecked, freeTag, accessTypeTag, PRICING, pricingStatus, pricingTag } from '../public/assets/facts.js';
import { MAIN_CATEGORIES, categoryTools } from './categories.js';
import { ADDED } from '../public/assets/added.js';
import STARS from '../data/stars.json' with { type: 'json' };
import { understand, understoodLabels, understoodTools } from './understand.js';
import { cleanTerm, isBot, recordMiss } from './search-misses.js';

export const TOOLS_PATH = '/tools/';

// the page's own state: the Launch List's filters, except that "free" is off unless asked for (?free=1)
export function toolsState(search = '') {
  const state = parseFilters(search);
  const p = new URLSearchParams(search);
  state.free = p.get('free') === '1';
  state.pricing = Object.hasOwn(PRICING, p.get('pricing') || '') ? p.get('pricing') : '';
  state.cat = MAIN_CATEGORIES.some(c => c.slug === p.get('cat')) ? p.get('cat') : '';
  state.raw = p.get('raw') === '1';   // "Search the exact words instead": no reading of the sentence
  if (!/[\p{L}\p{N}]/u.test(state.q || '')) state.q = '';   // only symbols ("%", an emoji): the full list, not "353 tools for “%”"
  return state;
}
// a filter state (free = Runs free on) -> its /tools/ address; Runs free is ?free=1 here, the other way round from the shared filters
export const toolsHref = state => { const q = filterQuery({ ...state, free: true }); const p = new URLSearchParams(q); if (state.free) p.set('free', '1'); if (state.pricing) p.set('pricing', state.pricing); if (state.cat) p.set('cat', state.cat); const s = p.toString(); return TOOLS_PATH + (s ? `?${s}` : ''); };

// the tools that pass the filters, in the order `state.sort` asks for (the list's own order by default)
// When no tool has every word of a search, the tools with some of them, the most words first (state.q is left as typed)
export function closestTools(state) {
  if (!state.q || !state.q.trim()) return [];
  const bySlug = new Map(TOOLS.map(t => [t.slug, t]));
  const inCat = state.cat ? new Set(categoryTools(MAIN_CATEGORIES.find(c => c.slug === state.cat)).map(t => t.slug)) : null;
  const rest = { ...state, q: '' };
  return ROWS.filter(r => matchesRow(r, rest)).map((r, i) => ({ r, i, n: rowWordHits(r, state.q) })).filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n || a.i - b.i).map(x => bySlug.get(slugOf(x.r[0])))
    .filter(t => (!state.pricing || pricingStatus(t.facts) === state.pricing) && (!inCat || inCat.has(t.slug))).slice(0, 12);
}

// A described search ("I run a small bakery and want to answer customer emails"), used when no tool has every word: what it was
// read as, and the tools that fit with why each one does (lib/understand.js). The page's own chips still apply. null: not used.
export function describedTools(state) {
  if (!state.q || !state.q.trim() || state.raw) return null;
  const u = understand(state.q);
  if (!u) return null;
  const bySlug = new Map(TOOLS.map(t => [t.slug, t]));
  const inCat = state.cat ? new Set(categoryTools(MAIN_CATEGORIES.find(c => c.slug === state.cat)).map(t => t.slug)) : null;
  const rest = { ...state, q: '' };
  const keep = r => { const t = bySlug.get(slugOf(r[0])); return matchesRow(r, rest) && (!state.pricing || pricingStatus(t.facts) === state.pricing) && (!inCat || inCat.has(t.slug)); };
  const picks = understoodTools(u, keep);
  return picks.length ? { labels: understoodLabels(u), picks } : null;
}

export function toolsMatching(state) {
  const bySlug = new Map(TOOLS.map(t => [t.slug, t]));
  const inCat = state.cat ? new Set(categoryTools(MAIN_CATEGORIES.find(c => c.slug === state.cat)).map(t => t.slug)) : null;
  return sortRows(ROWS.filter(r => matchesRow(r, state)), state.sort, ADDED, slugOf).map(r => bySlug.get(slugOf(r[0])))
    .filter(t => (!state.pricing || pricingStatus(t.facts) === state.pricing) && (!inCat || inCat.has(t.slug)));
}


// The sort links: plain links, so sorting works without a script; the filters and search words are kept
function sorts(state) {
  const items = [['', 'Default order'], ...Object.entries(SORTS)];
  return `<nav class="tp-sort" aria-label="Sort the tools"><span class="tp-sort-l">Sort</span>${items.map(([k, label]) => { const on = (state.sort || '') === k; return `<a rel="nofollow" href="${esc(toolsHref({ ...state, sort: k }))}"${on ? ' class="on" aria-current="true"' : ''}>${esc(label)}</a>`; }).join('')}</nav>`;
}

// The chips: who it is for, then how it runs. Each is a link that sets one filter (and keeps the search words); the active one is marked.
function chips(state) {
  const base = { ...state, for: 'all', setup: '', local: false, os: false, free: false, pricing: '', cat: '' };
  const items = [
    ['All tools', base, state.for === 'all' && !state.setup && !state.local && !state.os && !state.free && !state.pricing && !state.cat],
    ...Object.entries(FOR_OPTIONS).map(([k, label]) => [label, { ...base, for: k }, state.for === k]),
    ...Object.entries(SETUP_FILTERS).map(([k, label]) => [label, { ...base, setup: k }, state.setup === k]),
    ['Works with local AI', { ...base, local: true }, state.local],
    ['Open source', { ...base, os: true }, state.os],
    ['Runs free', { ...base, free: true }, state.free],
  ];
  const row = (label, list) => `<nav class="tp-chips" aria-label="${label}">${list.map(([l, st, on]) => `<a rel="nofollow" class="tp-chip${on ? ' on' : ''}" href="${esc(toolsHref(st))}"${on ? ' aria-current="true"' : ''}>${esc(l)}</a>`).join('')}</nav>`;
  const pricing = [['Any pricing', { ...state, pricing: '' }, !state.pricing], ...Object.entries(PRICING).map(([k, l]) => [l, { ...state, pricing: k }, state.pricing === k])];
  const cats = [['Any category', { ...state, cat: '' }, !state.cat], ...MAIN_CATEGORIES.map(c => [c.key, { ...state, cat: c.slug }, state.cat === c.slug])];
  return row('Filter the tools by pricing', pricing) + '\n<p class="tp-note">Paid-only tools are not listed: every tool here is free to use, has a real free plan, or is open source.</p>\n' + row('Filter the tools by category', cats) + '\n' +`<nav class="tp-chips" aria-label="Filter the tools">${items.map(([label, s, on]) => `<a rel="nofollow" class="tp-chip${on ? ' on' : ''}" href="${esc(toolsHref(s))}"${on ? ' aria-current="true"' : ''}>${esc(label)}</a>`).join('')}</nav>`;
}


// The structured data: the page as a CollectionPage whose main entity is every listed tool, in the order of the cards
const SITE = 'https://www.openorbia.com';
export const toolsJsonLd = (tools = TOOLS) => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'All AI tools on OpenOrbia',
  url: `${SITE}${TOOLS_PATH}`,
  mainEntity: { '@type': 'ItemList', numberOfItems: tools.length,
    itemListElement: tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${SITE}/tool/${t.slug}/` })) },
});

// On a long list the script shows the first TOOLS_SHOWN cards and a "Show all N tools" button (2026-12-25: the full list was about
// 190 phone screens). Every card stays in the HTML; without the script nothing is folded, and typing in the search box unfolds.
export const TOOLS_SHOWN = 24;
// What a search finds: exact matches, a sentence read as filters, or the closest matches. missKind says whether to record the search
// as one the list doesn't cover (lib/search-misses.js): 'none' (nothing at all), 'close' (only close matches), or null.
export function toolsResults(search = '') {
  const state = toolsState(search), exact = toolsMatching(state);
  const described = exact.length ? null : describedTools(state);
  const close = exact.length || described ? [] : closestTools(state);
  const tools = exact.length ? exact : described ? described.picks.map(p => p.tool) : close;
  const missKind = !state.q || exact.length || (described && described.picks.length) ? null : tools.length ? 'close' : 'none';
  return { state, exact, described, close, tools, missKind };
}

export function renderToolsPage(search = '', results = toolsResults(search)) {
  const { state, described, close, tools } = results;
  const whyOf = new Map(described ? described.picks.map(p => [p.tool.slug, p.why]) : []);
  const keep = ['for', 'setup', 'local', 'os', 'free', 'sort', 'pricing', 'cat'].map(k => { const v = new URLSearchParams(toolsHref({ ...state, q: '' }).split('?')[1] || '').get(k); return v ? `<input type="hidden" name="${k}" value="${esc(v)}">` : ''; }).join('');
  const body = `<section class="tp-hero">
  <div class="tp-floor" aria-hidden="true"></div>
  <h1>Find your <em>free AI tool</em></h1>
  <p class="tp-sub">Search by name, or describe what you need in a sentence, like “I run a small bakery and want to answer customer emails”. Each tool shows what is free, whether a card is needed, and the catch. <a href="/how-we-check/">How we check tools</a>.</p>
  <form class="tp-search" action="${TOOLS_PATH}" method="get" role="search">
    <div class="tp-field"><input id="q" name="q" type="search" value="${esc(state.q)}" placeholder="Find a free AI tool for transcribing meetings…" aria-label="Search free AI tools" maxlength="80" autocomplete="off"></div>${keep}
    <button class="btn pri" type="submit">Search</button>
  </form>
  <p class="tp-live" id="tp-live" role="status" aria-live="polite"></p>
  <div class="ai-bar" id="ai-bar" hidden><button class="ai-toggle" id="ai-toggle" type="button" aria-pressed="false" aria-describedby="ai-note"><span class="ai-spark" aria-hidden="true">✦</span> Search by meaning</button><span class="ai-note" id="ai-note" role="status" aria-live="polite">AI on your device. Nothing you type is sent anywhere.</span></div>
</section>
<section class="ai-res" id="ai-res" aria-labelledby="ai-h" hidden>
  <h2 id="ai-h"><span class="ai-spark" aria-hidden="true">✦</span> Closest by meaning to “<span id="ai-q"></span>”</h2>
  <ol class="ai-list" id="ai-list"></ol>
  <p class="ai-foot">Matched by meaning on your device, not ranked by anyone: check each tool’s free facts before you rely on it.</p>
</section>
${chips(state)}
${sorts(state)}
<section class="tp-results" aria-labelledby="tp-h">
  ${described ? `<p class="tp-read">We read this as: ${described.labels.map(l => `<span class="tg">${esc(l)}</span>`).join(' ')} <a href="${esc(toolsHref(state))}${toolsHref(state).includes('?') ? '&amp;' : '?'}raw=1">Search the exact words instead</a></p>` : ''}
  <h2 id="tp-h" class="tp-count">${described ? `${tools.length} ${tools.length === 1 ? 'tool fits' : 'tools fit'} “${esc(state.q)}”` : close.length ? `No tool has every word of “${esc(state.q)}”. ${tools.length} closest ${tools.length === 1 ? 'match' : 'matches'}` : `${tools.length} ${tools.length === 1 ? 'tool' : 'tools'}${state.q ? ` for “${esc(state.q)}”` : ''}`}</h2>
  ${tools.length ? `<ul class="tp-grid">${tools.map(t => toolCard(t, whyOf.get(t.slug) || [])).join('')}</ul>${tools.length > TOOLS_SHOWN ? `<p class="tp-more"><button class="btn ghost" id="tp-more" type="button" hidden>Show all ${tools.length} tools</button></p>` : ''}` : `<p class="tp-none">No tool matches yet. <a href="${TOOLS_PATH}">See all tools</a>, or <a href="/request/">tell us your task</a> and we will find a free setup.</p>`}
</section>`;
  return layout({
    title: 'All AI tools: free plans and open source | OpenOrbia',
    description: `All ${TOOLS.length} AI tools for productivity, automation, careers and security: free to use, free plans or open source. Paid services labeled.`,
    path: TOOLS_PATH,
    noindex: !!search && search !== '?',
    jsonLd: !search || search === '?' ? toolsJsonLd() : null,
    modules: ['tools-fx.js', 'ai-search.js'],
    body,
  });
}

// Sort and filter links carry rel="nofollow": every /tools/?… page is noindex with /tools/ as its canonical, and the chips combine into
// thousands of addresses. Without it, crawlers walked about 3,400 of them (Ahrefs Site Audit, 2026-12-24) and some got 503s at that load.
export function toolsPageResponse({ request, env, waitUntil } = {}) {
  const search = request ? new URL(request.url).search : '';
  const results = toolsResults(search);
  // a search the list doesn't cover is counted (no personal data; lib/search-misses.js), after the page is sent
  if (results.missKind && request && request.method === 'GET' && env && env.DB && !isBot(request)) {
    const term = cleanTerm(results.state.q);
    if (term) { const p = recordMiss(env.DB, term, results.missKind); if (typeof waitUntil === 'function') waitUntil(p); }
  }
  return new Response(renderToolsPage(search, results), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
  });
}
