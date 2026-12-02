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
import { logo } from './pages.js';
import { ROWS, TOOLS, FOR_OPTIONS, slugOf, isWebOnly, repoLabel } from '../public/assets/tools.js';
import { parseFilters, filterQuery, matchesRow, sortRows, SORTS, SETUP_FILTERS } from '../public/assets/launch-filters.js';
import { needsPaidService, formatChecked, freeTag, accessTypeTag, PRICING, pricingStatus, pricingTag } from '../public/assets/facts.js';
import { MAIN_CATEGORIES, categoryTools } from './categories.js';
import { ADDED } from '../public/assets/added.js';

export const TOOLS_PATH = '/tools/';

// the page's own state: the Launch List's filters, except that "free" is off unless asked for (?free=1)
export function toolsState(search = '') {
  const state = parseFilters(search);
  const p = new URLSearchParams(search);
  state.free = p.get('free') === '1';
  state.pricing = Object.hasOwn(PRICING, p.get('pricing') || '') ? p.get('pricing') : '';
  state.cat = MAIN_CATEGORIES.some(c => c.slug === p.get('cat')) ? p.get('cat') : '';
  return state;
}
// a filter state (free = Runs free on) -> its /tools/ address; Runs free is ?free=1 here, the other way round from the shared filters
export const toolsHref = state => { const q = filterQuery({ ...state, free: true }); const p = new URLSearchParams(q); if (state.free) p.set('free', '1'); if (state.pricing) p.set('pricing', state.pricing); if (state.cat) p.set('cat', state.cat); const s = p.toString(); return TOOLS_PATH + (s ? `?${s}` : ''); };

// the tools that pass the filters, in the order `state.sort` asks for (the list's own order by default)
export function toolsMatching(state) {
  const bySlug = new Map(TOOLS.map(t => [t.slug, t]));
  const inCat = state.cat ? new Set(categoryTools(MAIN_CATEGORIES.find(c => c.slug === state.cat)).map(t => t.slug)) : null;
  return sortRows(ROWS.filter(r => matchesRow(r, state)), state.sort, ADDED, slugOf).map(r => bySlug.get(slugOf(r[0])))
    .filter(t => (!state.pricing || pricingStatus(t.facts) === state.pricing) && (!inCat || inCat.has(t.slug)));
}

// "Claim listing": an email to launch@ with the tool and where it lives (its website for a closed-source web: tool, else its GitHub)
export function claimHref(t) {
  const where = isWebOnly(t.repo) ? (t.website || repoLabel(t.repo)) : t.github;
  return 'mailto:launch@openorbia.com?subject=' + encodeURIComponent('Claim listing: ' + t.name)
    + '&body=' + encodeURIComponent(`Hi OpenOrbia, I maintain ${t.name} (${where}) and would like to claim the listing.`);
}

// The sort links: plain links, so sorting works without a script; the filters and search words are kept
function sorts(state) {
  const items = [['', 'Default order'], ...Object.entries(SORTS)];
  return `<nav class="tp-sort" aria-label="Sort the tools"><span class="tp-sort-l">Sort</span>${items.map(([k, label]) => { const on = (state.sort || '') === k; return `<a href="${esc(toolsHref({ ...state, sort: k }))}"${on ? ' class="on" aria-current="true"' : ''}>${esc(label)}</a>`; }).join('')}</nav>`;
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
  const row = (label, list) => `<nav class="tp-chips" aria-label="${label}">${list.map(([l, st, on]) => `<a class="tp-chip${on ? ' on' : ''}" href="${esc(toolsHref(st))}"${on ? ' aria-current="true"' : ''}>${esc(l)}</a>`).join('')}</nav>`;
  const pricing = [['Any pricing', { ...state, pricing: '' }, !state.pricing], ...Object.entries(PRICING).map(([k, l]) => [l, { ...state, pricing: k }, state.pricing === k])];
  const cats = [['Any category', { ...state, cat: '' }, !state.cat], ...MAIN_CATEGORIES.map(c => [c.key, { ...state, cat: c.slug }, state.cat === c.slug])];
  return row('Filter the tools by pricing', pricing) + '\n<p class="tp-note">Paid-only tools are not listed: every tool here is free to use, has a real free plan, or is open source.</p>\n' + row('Filter the tools by category', cats) + '\n' +`<nav class="tp-chips" aria-label="Filter the tools">${items.map(([label, s, on]) => `<a class="tp-chip${on ? ' on' : ''}" href="${esc(toolsHref(s))}"${on ? ' aria-current="true"' : ''}>${esc(label)}</a>`).join('')}</nav>`;
}

function card(t) {
  const f = t.facts || {}, checked = formatChecked(f.lastChecked), out = t.github || t.website;
  const tags = [
    pricingTag(f),   // one pricing status: Free to use, Free with optional paid features, Needs a paid service, or Pricing not confirmed
    accessTypeTag(f),   // what the maker sells: Free, Free plan + paid tiers, Open source + paid plans, or Not confirmed
    f.cardRequired === 'no' ? '<span class="tg">No card</span>' : '',
    t.localAI ? '<span class="tg loc">Works with local AI</span>' : '',
    t.badge === 'os' ? '<span class="tg os">Open source</span>' : '',
    t.founder ? "<span class=\"tg fnd\">Built by Khaja Syed, OpenOrbia's founder</span>" : '',   // the disclosure, wherever the tool appears
  ].join('');
  return `<li class="tp-card">
    <a class="tp-go" href="/tool/${esc(t.slug)}/" aria-label="${esc(t.name)}: see the tool page"><span aria-hidden="true">↗</span></a>
    <div class="tp-top">${logo(t, 44)}<div><h2><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a></h2><p class="tp-for">${esc(categoryName(t.category))}</p></div></div>
    <p class="tp-desc">${esc(t.description)}</p>
    <p class="tp-tags">${tags}</p>
    ${checked ? `<p class="tp-chk"><span aria-hidden="true">✓</span> Docs checked ${esc(checked)}</p>` : ''}
    <p class="tp-foot">${out ? `<a href="${esc(out)}" data-tool="${esc(t.slug)}" target="_blank" rel="noopener">${t.github ? 'View on GitHub' : 'Visit website'} ↗</a>` : ''}<a class="cmp" href="/compare/?tools=${esc(t.slug)}">Compare</a>${t.founder ? '' : `<a class="claim" href="${esc(claimHref(t))}">Claim listing</a>`}</p>
  </li>`;
}

// The structured data: the page as a CollectionPage whose main entity is every listed tool, in the order of the cards
const SITE = 'https://openorbia.com';
export const toolsJsonLd = (tools = TOOLS) => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'All AI tools on OpenOrbia',
  url: `${SITE}${TOOLS_PATH}`,
  mainEntity: { '@type': 'ItemList', numberOfItems: tools.length,
    itemListElement: tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${SITE}/tool/${t.slug}/` })) },
});

export function renderToolsPage(search = '') {
  const state = toolsState(search), tools = toolsMatching(state);
  const keep = ['for', 'setup', 'local', 'os', 'free', 'sort', 'pricing', 'cat'].map(k => { const v = new URLSearchParams(toolsHref({ ...state, q: '' }).split('?')[1] || '').get(k); return v ? `<input type="hidden" name="${k}" value="${esc(v)}">` : ''; }).join('');
  const body = `<section class="tp-hero">
  <p class="tp-eyebrow">${TOOLS.length} AI tools · free to use, free plans or open source · checked against official docs</p>
  <h1>Find your <em>AI tool</em></h1>
  <p class="tp-sub">Search every tool on OpenOrbia. Each one shows what is free, whether a card is needed, and the catch. <a href="/how-we-check/">How we check tools</a>.</p>
  <form class="tp-search" action="${TOOLS_PATH}" method="get" role="search">
    <input id="q" name="q" type="search" value="${esc(state.q)}" placeholder="Find a free AI tool for transcribing meetings…" aria-label="Search free AI tools" maxlength="80" autocomplete="off">${keep}
    <button class="btn pri" type="submit">Search</button>
  </form>
</section>
${chips(state)}
${sorts(state)}
<section class="tp-results" aria-labelledby="tp-h">
  <h2 id="tp-h" class="tp-count">${tools.length} ${tools.length === 1 ? 'tool' : 'tools'}${state.q ? ` for “${esc(state.q)}”` : ''}</h2>
  ${tools.length ? `<ul class="tp-grid">${tools.map(card).join('')}</ul>` : `<p class="tp-none">No tool matches yet. <a href="${TOOLS_PATH}">See all tools</a>, or <a href="/request/">tell us your task</a> and we will find a free setup.</p>`}
</section>`;
  return layout({
    title: 'All AI tools: free plans and open source | OpenOrbia',
    description: `All ${TOOLS.length} AI tools for productivity, automation, careers and security: free to use, free plans or open source. Paid services labeled.`,
    path: TOOLS_PATH,
    noindex: !!search && search !== '?',
    jsonLd: !search || search === '?' ? toolsJsonLd() : null,
    body,
  });
}

export const toolsPageResponse = ({ request } = {}) => new Response(renderToolsPage(request ? new URL(request.url).search : ''), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
