// /research/: OpenOrbia Research, the media-ready package around the AI Freedom Index (founder's request, 2026-12-26). Built on the
// Index's grades (lib/freedom-index.js), downloads and citation terms, and on the Free AI Index history (data/free-ai-index.json):
//
//   headline findings  written from the live numbers; a headline only appears when its numbers support it (see HEADLINES)
//   category numbers   the same marks for each of the four category pages, with a no-script-needed picker
//   charts             SVG images at /research/chart/<id>.svg, made from the same numbers, free to share with a credit
//   history            how the list's numbers moved since the record starts; edition-to-edition comparison starts with 2028
//   data               /api/research.json (everything on this page), plus the Index's CSV and JSON
//
// Every number is "of the tools on OpenOrbia's list", never "of all AI tools": the list is free tools that passed our listing rule.

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { TOOLS } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { MAIN_CATEGORIES, categoryTools } from './categories.js';
import { freedomOf, freedomRows, MARKS, FREEDOM_PATH, FREEDOM_CSV, FREEDOM_JSON, EDITION } from './freedom-index.js';
import { VERSION } from './free-ai-index.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };
import { embedSection } from './research-stats.js';

export const RESEARCH_PATH = '/research/';
export const RESEARCH_JSON = '/api/research.json';
export const chartPath = id => `/research/chart/${id}.svg`;
const SITE = 'https://www.openorbia.com';
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
const bySlug = new Map(TOOLS.map(t => [t.slug, t]));

// The numbers for any set of graded rows (rows from freedomOf)
export function tally(rows) {
  const n = rows.length, has = k => rows.filter(r => r.marks[k]).length;
  const tool = r => bySlug.get(r.slug)?.facts || {};
  return {
    n,
    allFive: rows.filter(r => r.score === 5).length,
    fullyFree: rows.filter(r => r.marks.noCard && r.marks.noPaidKey).length,
    noCard: has('noCard'), noPaidKey: has('noPaidKey'), yourData: has('yourData'), openSource: has('openSource'), checked: has('checked'),
    needsCard: rows.filter(r => tool(r).cardRequired === 'yes').length,
    cardUnconfirmed: rows.filter(r => !['yes', 'no'].includes(tool(r).cardRequired)).length,
    needsPaid: rows.filter(r => needsPaidService(tool(r))).length,
    byScore: [5, 4, 3, 2, 1, 0].map(s => ({ score: s, n: rows.filter(r => r.score === s).length })),
  };
}

export const allTally = () => tally(freedomRows());
export function categoryTallies() {
  return MAIN_CATEGORIES.map(c => ({ slug: c.slug, name: c.key, path: `/category/${c.slug}/`, ...tally(categoryTools(c).filter(t => !t.founder).map(t => freedomOf(t))) }));
}

// Headlines: each says what it claims, and `when` says when the numbers support it. Unsupported ones are left out, not softened.
export const HEADLINES = [
  { id: 'all-five', when: s => s.n > 0, text: s => `${s.allFive} of ${s.n} free AI tools on OpenOrbia's list pass all five freedom checks` },
  { id: 'card', when: s => s.n > 0, text: s => `How many free AI tools need a credit card? ${s.needsCard} of ${s.n} on OpenOrbia's list do; for ${s.cardUnconfirmed} more, the official docs don't say` },
  { id: 'hidden-cost', when: s => s.needsPaid > 0, text: s => `The hidden cost of free AI software: ${s.needsPaid} of ${s.n} listed tools only work with a paid service or paid API key` },
  { id: 'your-data', when: s => s.n > 0, text: s => `${s.yourData} of ${s.n} free AI tools on OpenOrbia's list can keep your data on your own computer or server` },
  { id: 'open-source', when: s => s.n > 0, text: s => `${pct(s.openSource, s.n)}% of the free AI tools on OpenOrbia's list are open source (${s.openSource} of ${s.n})` },
];
export const headlines = (s = allTally()) => HEADLINES.filter(h => h.when(s)).map(h => ({ id: h.id, text: h.text(s) }));

// The category with the highest share of fully free tools, only when it is clearly ahead (5 points or more) of the next one
export function categoryLead(cats = categoryTallies()) {
  const ranked = cats.filter(c => c.n >= 10).map(c => ({ ...c, share: pct(c.fullyFree, c.n) })).sort((a, b) => b.share - a.share);
  if (ranked.length < 2 || ranked[0].share - ranked[1].share < 5) return null;
  return { name: ranked[0].name, share: ranked[0].share, next: ranked[1].name, nextShare: ranked[1].share };
}

// History: the list's own numbers per version of the Free AI Index (counts are stored with each version)
export function historyRows(history = HISTORY) {
  return (history.entries || []).map(e => ({ date: e.date, tools: e.counts.tools, noCard: e.counts.card.no, needsCard: e.counts.card.yes, needsPaid: e.counts.paidService.required, openSource: e.counts.openSource }));
}

// ---------- charts: SVG, one color, labels in text ink, nothing loaded from outside ----------
const FONT = 'system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif';
const INK = '#191919', INK2 = '#666666', BAR = '#257de0', TRACK = '#eef1f6';
const xml = s => esc(s);

function barChart({ title, subtitle, bars, total }) {
  const W = 760, left = 230, right = 90, top = 92, row = 44, H = top + bars.length * row + 52, plot = W - left - right;
  const max = total || Math.max(...bars.map(b => b.value), 1);
  const rows = bars.map((b, i) => {
    const y = top + i * row, w = Math.max(2, Math.round((plot * b.value) / max));
    const value = total ? `${b.value} (${pct(b.value, total)}%)` : String(b.value);
    return `<text x="${left - 12}" y="${y + 19}" text-anchor="end" font-size="14" fill="${INK}">${xml(b.label)}</text>
<rect x="${left}" y="${y + 4}" width="${plot}" height="22" rx="4" fill="${TRACK}"/>
<rect x="${left}" y="${y + 4}" width="${w}" height="22" rx="4" fill="${BAR}"/>
<text x="${left + plot + 8}" y="${y + 20}" font-size="13" fill="${INK}">${xml(value)}</text>`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="ct cd" font-family="${FONT}">
<title id="ct">${xml(title)}</title><desc id="cd">${xml(bars.map(b => `${b.label}: ${b.value}`).join('; '))}</desc>
<rect width="${W}" height="${H}" fill="#ffffff"/>
<text x="24" y="38" font-size="20" font-weight="700" fill="${INK}">${xml(title)}</text>
<text x="24" y="62" font-size="13" fill="${INK2}">${xml(subtitle)}</text>
${rows}
<text x="24" y="${H - 18}" font-size="12" fill="${INK2}">Source: OpenOrbia AI Freedom Index ${EDITION}, version ${xml(VERSION)} · openorbia.com/research · CC BY 4.0</text>
</svg>
`;
}

export const CHARTS = {
  freedoms: { name: 'Share of tools with each freedom', build: () => { const s = allTally(); return barChart({ title: 'How free are free AI tools?', subtitle: `Each freedom, out of ${s.n} tools on OpenOrbia's list`, total: s.n, bars: MARKS.map(m => ({ label: m.label, value: s[m.key] })) }); } },
  scores: { name: 'Tools by number of freedoms', build: () => { const s = allTally(); return barChart({ title: 'Freedom checks passed', subtitle: `Number of tools by checks passed (of 5), out of ${s.n}`, total: s.n, bars: s.byScore.map(b => ({ label: `${b.score} of 5`, value: b.n })) }); } },
  card: { name: 'Card requirement', build: () => { const s = allTally(); return barChart({ title: 'Do free AI tools need a card?', subtitle: `What the official docs say, ${s.n} tools on OpenOrbia's list`, total: s.n, bars: [{ label: 'No card needed', value: s.noCard }, { label: 'Card needed', value: s.needsCard }, { label: "Docs don't say", value: s.cardUnconfirmed }] }); } },
  categories: { name: 'Fully free tools by category', build: () => { const cats = categoryTallies(); return barChart({ title: 'Fully free, by category', subtitle: 'Share of each category with no card and no paid key needed', total: 100, bars: cats.map(c => ({ label: c.name, value: pct(c.fullyFree, c.n) })) }).replace(/(\d+) \(\1%\)/g, '$1%'); } },
};

// ---------- the page ----------
const statCell = (v, n) => `<b>${number(v)}</b> <span class="tool-note">${pct(v, n)}%</span>`;

export function renderResearch() {
  const s = allTally(), cats = categoryTallies(), lead = categoryLead(cats), hist = historyRows();
  const first = hist[0], last = hist[hist.length - 1];
  const groups = [{ slug: 'all', name: `All ${s.n} tools`, ...s }, ...cats];
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>OpenOrbia Research · ${EDITION} edition · data of ${esc(VERSION)}</span>
  <h1>OpenOrbia <em>Research</em></h1>
  <p>How free are free AI tools, really? Numbers from ${s.n} free AI tools we check against their official docs (the ${TOOLS.length} listed, less ${TOOLS.length - s.n} built by OpenOrbia's founder), with charts, downloads and every source. Free to use with a credit.</p>
  <p class="cat-how"><a href="${FREEDOM_PATH}">AI Freedom Index ${EDITION}</a> · <a href="/price-watch/">Price Watch</a> · <a href="/observatory/">Observatory</a> · <a href="#embed-stats">Embed a statistic</a> · <a href="${RESEARCH_JSON}">All numbers as JSON</a> · <a href="${FREEDOM_CSV}">Tool-level CSV</a></p>
</section>
<section class="about" aria-labelledby="rs-head-h">
  <h2 id="rs-head-h">Headline findings</h2>
  <ul>${headlines(s).map(h => `<li>${esc(h.text)}.</li>`).join('')}${lead ? `<li>${esc(lead.name)} tools are the most often fully free: ${lead.share}%, against ${lead.nextShare}% for ${esc(lead.next)}.</li>` : ''}</ul>
  <p class="tool-note">Each line is written from the live numbers and appears only when they support it. "Fully free" means no card and no paid service or key needed. All numbers are of the tools on OpenOrbia's list, not of every AI tool.</p>
</section>
<section class="about" aria-labelledby="rs-cat-h">
  <h2 id="rs-cat-h">By category</h2>
  <p class="rs-pick" hidden>${groups.map((g, i) => `<button class="btn ghost" type="button" data-rs="${esc(g.slug)}" aria-pressed="${i === 0}">${esc(g.name)}</button>`).join(' ')}</p>
  ${groups.map(g => `<div class="rs-group" data-rs-group="${esc(g.slug)}">
  <h3>${g.path ? `<a href="${esc(g.path)}">${esc(g.name)}</a>` : esc(g.name)} <span class="tool-note">${g.n} tools</span></h3>
  <div class="dir-table-wrap"><table class="dir-table"><thead><tr><th scope="col">Measure</th><th scope="col">Tools</th></tr></thead><tbody>
  <tr><td>Pass all five checks</td><td>${statCell(g.allFive, g.n)}</td></tr>
  <tr><td>Fully free (no card, no paid key)</td><td>${statCell(g.fullyFree, g.n)}</td></tr>
  <tr><td>Need a card</td><td>${statCell(g.needsCard, g.n)}</td></tr>
  <tr><td>Card: docs don't say</td><td>${statCell(g.cardUnconfirmed, g.n)}</td></tr>
  <tr><td>Need a paid service or key</td><td>${statCell(g.needsPaid, g.n)}</td></tr>
  <tr><td>Keep your data with you</td><td>${statCell(g.yourData, g.n)}</td></tr>
  <tr><td>Open source</td><td>${statCell(g.openSource, g.n)}</td></tr>
  </tbody></table></div></div>`).join('\n  ')}
  <p class="tool-note">Some tools belong to two categories, so the categories add up to more than ${s.n}.</p>
</section>
<section class="about" aria-labelledby="rs-charts-h">
  <h2 id="rs-charts-h">Charts to share</h2>
  <p>Each chart is an image made from the numbers above, with the source written on it. Use it in an article or a post with a link to this page.</p>
  ${Object.entries(CHARTS).map(([id, c]) => `<figure class="rs-chart"><img src="${chartPath(id)}" alt="${esc(c.name)}, chart from OpenOrbia Research" width="760" loading="lazy" style="max-width:100%;height:auto"><figcaption>${esc(c.name)} · <a href="${chartPath(id)}" download="openorbia-${id}.svg">Download</a></figcaption></figure>`).join('\n  ')}
</section>
${embedSection()}
<section class="about" aria-labelledby="rs-hist-h">
  <h2 id="rs-hist-h">How the numbers moved</h2>
  <p>Since the record starts on ${esc(first.date)}, the list grew from ${first.tools} to ${last.tools} tools. Every version is in the <a href="/free-ai-index/changes/">Free AI Index change log</a>. This is the first annual edition; from ${EDITION + 1}, this section compares editions.</p>
  <details><summary>Every version of the list</summary>
  <div class="dir-table-wrap"><table class="dir-table"><thead><tr><th scope="col">Version</th><th scope="col">Tools</th><th scope="col">No card</th><th scope="col">Card needed</th><th scope="col">Paid service needed</th><th scope="col">Open source</th></tr></thead>
  <tbody>${hist.map(h => `<tr><td>${esc(h.date)}</td><td>${h.tools}</td><td>${h.noCard}</td><td>${h.needsCard}</td><td>${h.needsPaid}</td><td>${h.openSource}</td></tr>`).join('')}</tbody></table></div>
  </details>
  <p class="tool-note">Growth here mostly means we listed more tools, not that tools changed. Changes to listed tools are on <a href="/price-watch/">Price Watch</a>.</p>
</section>
<section class="about" aria-labelledby="rs-method-h">
  <h2 id="rs-method-h">Method and sources</h2>
  <ul>
    <li>Every number comes from each tool's checked facts. How each freedom is decided: <a href="${FREEDOM_PATH}#fi-method-h">the Index method</a>. How we check: <a href="/how-we-check/">How we check</a>.</li>
    <li>Sources: each tool's OpenOrbia page links the official pricing pages and docs behind its facts.</li>
    <li>Data: <a href="${RESEARCH_JSON}">this page as JSON</a>, every tool in <a href="${FREEDOM_CSV}">CSV</a> and <a href="${FREEDOM_JSON}">JSON</a>. Licensed <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>: use it freely with a credit to OpenOrbia and a link.</li>
    <li>OpenOrbia's founder builds some listed tools; those are left out of every number here.</li>
  </ul>
  <p class="tool-note">Writing about this? See the <a href="/press/">press page</a>, or cite: OpenOrbia, AI Freedom Index ${EDITION} (version ${esc(VERSION)}), ${SITE}${RESEARCH_PATH}</p>
</section>
<script src="${asset('research.js')}" defer></script>`;
  return layout({
    title: `OpenOrbia Research: how free are free AI tools? | OpenOrbia`,
    description: `${s.allFive} of ${s.n} free AI tools pass all five freedom checks; ${s.needsCard} need a card. Category numbers, charts and data, checked against official docs.`,
    path: RESEARCH_PATH,
    body,
  });
}

export function researchData() {
  const s = allTally();
  return {
    about: `OpenOrbia Research, ${EDITION} edition. Numbers are of the tools on OpenOrbia's list. License: CC BY 4.0, credit OpenOrbia with a link to ${SITE}${RESEARCH_PATH}`,
    version: VERSION, edition: EDITION, overall: s, categories: categoryTallies(), headlines: headlines(s), history: historyRows(),
    charts: Object.keys(CHARTS).map(id => `${SITE}${chartPath(id)}`),
  };
}

const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' };
const SVG = { 'content-type': 'image/svg+xml; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=21600' };
export const researchResponse = () => new Response(renderResearch(), { headers: HTML });
export const researchJsonResponse = () => new Response(JSON.stringify(researchData(), null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' } });
export function chartResponse({ params }) {
  const m = /^([a-z]+)\.svg$/.exec(String(params?.file ?? ''));
  const c = m && Object.hasOwn(CHARTS, m[1]) ? CHARTS[m[1]] : null;
  if (!c) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(c.build(), { headers: SVG });
}
