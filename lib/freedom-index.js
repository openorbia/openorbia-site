// /ai-freedom-index/: "The 2027 OpenOrbia AI Freedom Index" (founder's request, 2026-12-26), the yearly public report on how free the
// free AI tools on OpenOrbia's list really are. It is a grade, not a ranking: every tool gets one mark for each freedom the docs confirm,
// and the page shows how many tools reach each level. No weights, no editor's pick, nothing a maker can pay for.
//
// The five marks, all read from the facts on each tool page (public/assets/tools.js), so the report never says anything a tool page
// doesn't:
//   no card       the docs say no card is needed to start (facts.cardRequired === 'no')
//   no paid key   the main job works without a paid service such as a paid API key (paidDeps.level is not 'required')
//   your data     it runs on your computer or your own server (dataLocation)
//   open source   an open-source license (badge 'os'), which also allows commercial use; hosted tools say "check the terms"
//   checked       its free facts were re-read against the official docs in the last 92 days
// API access is not graded: OpenOrbia does not check API terms for every tool, and the report says so.
//
// Downloads: /api/ai-freedom-index.json and /api/ai-freedom-index.csv, free to reuse with attribution (CC BY 4.0).

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { TOOLS } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { RECHECK_DAYS } from './free-ai-index-data.js';
import { VERSION } from './free-ai-index.js';
import { CONTACT_EMAIL } from './footer.js';
import { dayLabelLong } from './time.js';

export const FREEDOM_PATH = '/ai-freedom-index/';
export const FREEDOM_JSON = '/api/ai-freedom-index.json';
export const FREEDOM_CSV = '/api/ai-freedom-index.csv';
export const EDITION = 2027;
const SITE = 'https://www.openorbia.com';
const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
const noon = date => Date.parse(`${date}T12:00:00Z`);
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);

export const MARKS = [
  { key: 'noCard', label: 'No card', long: 'No card needed to start' },
  { key: 'noPaidKey', label: 'No paid key', long: 'Works without a paid service or paid API key' },
  { key: 'yourData', label: 'Your data', long: 'Runs on your computer or your own server' },
  { key: 'openSource', label: 'Open source', long: 'Open-source license (commercial use allowed by the license)' },
  { key: 'checked', label: 'Checked', long: `Free facts re-checked against the docs in the last ${RECHECK_DAYS} days` },
];

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// One tool's marks, from its facts only. `at` (ms) is the date the re-check window is measured from.
export function freedomOf(t, at = noon(VERSION)) {
  const f = t.facts || {};
  const marks = {
    noCard: f.cardRequired === 'no',
    noPaidKey: !needsPaidService(f) && !!f.paidDeps,
    yourData: /^(Runs on your computer|Your server)/.test(f.dataLocation || ''),
    openSource: t.badge === 'os',
    checked: ISO.test(f.lastChecked || '') && at - noon(f.lastChecked) <= RECHECK_DAYS * 864e5,
  };
  return {
    slug: t.slug, name: t.name, category: t.category, license: t.license || null, url: `${SITE}/tool/${t.slug}/`,
    marks, score: Object.values(marks).filter(Boolean).length,
    commercialUse: marks.openSource ? 'Allowed by its open-source license' : 'Check the terms (not graded)',
    freeTier: f.freeTier || null, catch: f.catch || null, lastChecked: f.lastChecked || null,
  };
}

// Every listed tool except the founder's own, best score first, then by name
export function freedomRows(tools = TOOLS, at) {
  return tools.filter(t => !t.founder).map(t => freedomOf(t, at)).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export function findings(rows = freedomRows()) {
  const n = rows.length, count = k => rows.filter(r => r.marks[k]).length;
  const byScore = [5, 4, 3, 2, 1, 0].map(s => ({ score: s, n: rows.filter(r => r.score === s).length }));
  return { n, byScore, noCard: count('noCard'), noPaidKey: count('noPaidKey'), yourData: count('yourData'), openSource: count('openSource'), checked: count('checked'),
    fullyFree: rows.filter(r => r.marks.noCard && r.marks.noPaidKey).length };
}

const yes = '<span class="dir-free">Yes</span>';
const no = '<span class="tool-note">No</span>';

export function renderFreedom(rows = freedomRows()) {
  const s = findings(rows);
  const asOf = dayLabelLong(noon(VERSION));
  const cite = `OpenOrbia AI Freedom Index ${EDITION}, version ${VERSION}, ${SITE}${FREEDOM_PATH}`;
  const top = rows.filter(r => r.score === 5);
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${EDITION} edition · ${number(s.n)} tools · version ${esc(VERSION)}</span>
  <h1>The ${EDITION} OpenOrbia <em>AI Freedom Index</em></h1>
  <p>How free are free AI tools, really? We graded every tool on OpenOrbia's list on five freedoms the official docs can confirm: no card, no paid API key, your data stays with you, an open-source license, and facts checked in the last 3 months. A grade, not a ranking: no weights, no editor's pick, and nobody can pay for a mark.</p>
</section>
<section class="about" aria-labelledby="fi-key-h">
  <h2 id="fi-key-h">Key findings</h2>
  <ul>
    <li><b>${number(s.fullyFree)} of ${number(s.n)}</b> tools (${pct(s.fullyFree, s.n)}%) are free with no card and no paid key needed.</li>
    <li><b>${number(s.n - s.noPaidKey)}</b> tools (${pct(s.n - s.noPaidKey, s.n)}%) are free to get but need a paid service, usually an AI provider's API key, to do their main job: the most common hidden cost.</li>
    <li><b>${number(s.yourData)}</b> (${pct(s.yourData, s.n)}%) can run on your own computer or server, so your data never has to leave it.</li>
    <li><b>${number(s.openSource)}</b> (${pct(s.openSource, s.n)}%) are open source, which also means commercial use is allowed by the license.</li>
    <li><b>${number(top.length)}</b> tools earn all five marks.</li>
  </ul>
</section>
<section class="about" aria-labelledby="fi-grade-h">
  <h2 id="fi-grade-h">How many tools reach each grade</h2>
  <div class="dir-table-wrap"><table class="dir-table">
    <thead><tr><th scope="col">Marks</th><th scope="col">Tools</th><th scope="col">Share</th></tr></thead>
    <tbody>${s.byScore.map(b => `<tr><td>${b.score} of 5</td><td>${number(b.n)}</td><td>${pct(b.n, s.n)}%</td></tr>`).join('')}</tbody>
  </table></div>
</section>
<section class="about" aria-labelledby="fi-all-h">
  <h2 id="fi-all-h">Every tool, graded</h2>
  <p class="tool-note">Sorted by marks, then by name. Each tool's page has the sources behind every mark. The same data is in the <a href="${FREEDOM_CSV}">CSV</a>.</p>
  <details><summary>See all ${number(rows.length)} tools and their marks</summary>
  <div class="dir-table-wrap"><table class="dir-table">
    <thead><tr><th scope="col">Tool</th><th scope="col">Marks</th>${MARKS.map(m => `<th scope="col">${esc(m.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr><td><a href="/tool/${esc(r.slug)}/">${esc(r.name)}</a></td><td>${r.score}/5</td>${MARKS.map(m => `<td>${r.marks[m.key] ? yes : no}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>
  </details>
</section>
<section class="about" aria-labelledby="fi-method-h">
  <h2 id="fi-method-h">Methodology</h2>
  <ul>
    ${MARKS.map(m => `<li><b>${esc(m.label)}:</b> ${esc(m.long)}.</li>`).join('\n    ')}
    <li><b>Which tools:</b> every tool on OpenOrbia's list that is free to use: a real free plan with no trial, or open source. Paid-only tools aren't listed, so this describes free AI tools, not all AI products. Tools built by OpenOrbia's founder are left out.</li>
    <li><b>Where the facts come from:</b> each tool's official pricing page, docs and license, linked on its tool page and re-read at least every 3 months. <a href="/how-we-check/">How we check tools</a>.</li>
    <li><b>Not graded:</b> API access and the commercial terms of hosted (non-open-source) tools. We don't check those for every tool, so we say "check the terms" rather than guess.</li>
    <li><b>A mark the docs don't confirm is not given.</b> "No" can mean the docs don't say. Makers can <a href="/contact/">send a correction</a> with a link to their docs.</li>
    <li><b>Nobody can pay for a mark.</b> Votes, stars, traffic and anything a maker paid for play no part.</li>
  </ul>
  <p class="tool-note">Version ${esc(VERSION)} (${esc(asOf)}). The Index updates whenever a tool is re-checked; <a href="/price-watch/">Price Watch</a> lists what changed.</p>
</section>
<section class="about" aria-labelledby="fi-press-h">
  <h2 id="fi-press-h">Use these findings</h2>
  <p>Journalists, bloggers, researchers and creators may quote, chart and republish these findings and the data, free, under <a href="${LICENSE_URL}" target="_blank" rel="noopener">CC BY 4.0</a>: credit "OpenOrbia AI Freedom Index" and link to this page.</p>
  <div class="contact"><code id="fi-cite">${esc(cite)}</code><button class="copy" type="button" data-copy="${esc(cite)}" data-copied="Copied" aria-describedby="fi-cite">Copy citation</button></div>
  <ul>
    <li>Download the data: <a href="${FREEDOM_CSV}">CSV</a> · <a href="${FREEDOM_JSON}">JSON</a> (every tool, its five marks, free tier and catch).</li>
    <li>Charts and more numbers: <a href="/state-of-free-ai/">State of Free AI</a>.</li>
    <li>Questions, or a cut of the data for a story: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</li>
  </ul>
</section>`;
  return layout({
    title: `AI Freedom Index ${EDITION}: how free are free AI tools? | OpenOrbia`,
    description: `${s.n} free AI tools graded on five freedoms: no card, no paid API key, your data, open source, recently checked. Only ${pct(s.fullyFree, s.n)}% need neither a card nor a paid key.`,
    path: FREEDOM_PATH,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'Dataset', name: `OpenOrbia AI Freedom Index ${EDITION}`,
      description: `${s.n} free AI tools graded on five freedoms confirmed by their official docs.`,
      url: `${SITE}${FREEDOM_PATH}`, version: VERSION, dateModified: VERSION, isAccessibleForFree: true, license: LICENSE_URL,
      creator: { '@type': 'Organization', name: 'OpenOrbia', url: SITE },
      distribution: [{ '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${SITE}${FREEDOM_CSV}` }, { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE}${FREEDOM_JSON}` }],
    },
    body,
  });
}

const csvCell = v => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function freedomCsv(rows = freedomRows()) {
  const head = ['name', 'url', 'category', 'score', ...MARKS.map(m => m.key), 'commercial_use', 'license', 'free_tier', 'catch', 'last_checked'];
  const lines = rows.map(r => [r.name, r.url, r.category, r.score, ...MARKS.map(m => (r.marks[m.key] ? 'yes' : 'no')), r.commercialUse, r.license, r.freeTier, r.catch, r.lastChecked].map(csvCell).join(','));
  return `${head.join(',')}\n${lines.join('\n')}\n`;
}

const DATA_HEADERS = { 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' };
export const freedomResponse = () => new Response(renderFreedom(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
export const freedomJsonResponse = () => new Response(JSON.stringify({
  name: `OpenOrbia AI Freedom Index ${EDITION}`, version: VERSION, docs: `${SITE}${FREEDOM_PATH}`, license: 'CC BY 4.0', license_url: LICENSE_URL,
  attribution: `OpenOrbia AI Freedom Index ${EDITION}, ${SITE}${FREEDOM_PATH}`, marks: MARKS, findings: findings(), tools: freedomRows(),
}, null, 1), { headers: { 'content-type': 'application/json; charset=utf-8', ...DATA_HEADERS } });
export const freedomCsvResponse = () => new Response(freedomCsv(), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `inline; filename="openorbia-ai-freedom-index-${EDITION}.csv"`, ...DATA_HEADERS } });
