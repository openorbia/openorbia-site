// The Free AI Index: the Launch List as a versioned dataset, with its change history and a monthly "State of Free AI" report.
//   /free-ai-index/            today's counts, the downloads, recent changes, the reports
//   /free-ai-index/changes/    every version, newest first
//   /free-ai-index/YYYY-MM/    the report for one month
//   /api/free-ai-index.json    the version history (data/free-ai-index.json, built by npm run build:index)
// Today's counts come from public/assets/tools.js at request time; past counts and changes from data/free-ai-index.json, which is
// built from the git history of the same file. Nothing is typed in. A change means our listing changed (a correction, a re-check or
// a change by the maker), and the pages say so: this is not a claim about what makers changed.

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { dayLabelLong } from './time.js';
import { API_PATH } from './tools-api.js';
import { TRACKED, indexCounts } from './free-ai-index-data.js';
import { TOOLS, CATEGORIES } from '../public/assets/tools.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

export const INDEX_PATH = '/free-ai-index/';
export const INDEX_API_PATH = '/api/free-ai-index.json';
export const ENTRIES = HISTORY.entries;
export const VERSION = ENTRIES.at(-1).date;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const noon = date => Date.parse(`${date}T12:00:00Z`);
const monthName = m => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${m}-01T12:00:00Z`));
const toolLink = (t, live) => (live ? `<a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a>` : esc(t.name));
const LIVE = new Set(TOOLS.map(t => t.slug));
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '');

// Every month from the first version to `now`'s month, oldest first
export function reportMonths(now = Date.now()) {
  const out = [];
  let [y, m] = ENTRIES[0].date.slice(0, 7).split('-').map(Number);
  const end = new Date(now).toISOString().slice(0, 7);
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key > end) break;
    out.push(key);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}
export const reportPaths = (now = Date.now()) => reportMonths(now).map(m => `${INDEX_PATH}${m}/`);

// The rows of the counts table, from one indexCounts() result
function countRows(c) {
  return [
    ['Tools listed', number(c.tools), `${Object.entries(c.audiences).map(([k, n]) => `${CATEGORIES[k]}: ${n}`).join(' · ')}`],
    ['No card needed', number(c.card.no), `${pct(c.card.no, c.tools)} of tools. Card required: ${c.card.yes}. Not confirmed in the docs: ${c.card.notConfirmed}.`],
    ['Need a paid service', number(c.paidService.required), `Paid service optional: ${c.paidService.optional}. None needed: ${c.paidService.none}.${c.paidService.notStated ? ` Not stated: ${c.paidService.notStated}.` : ''}`],
    ['Work with local AI', number(c.localAI), `${pct(c.localAI, c.tools)} of tools can use a model on your own computer or server.`],
    ['Open-source license', number(c.openSource), 'The rest are source-available or carry extra terms; each tool page names its license.'],
    ['Checked in the last 3 months', number(c.checkedWithin3Months), 'Free facts re-read against the official docs within 92 days.'],
  ];
}
const countsTable = c => `<dl class="facts">${countRows(c).map(([k, v, note]) => `<div><dt>${esc(k)}</dt><dd><b>${esc(v)}</b> <span class="tool-note">${esc(note)}</span></dd></div>`).join('')}</dl>`;

const show = v => (v === null ? 'Not stated' : String(v));
function entryHtml(e, first) {
  const parts = [];
  if (first) parts.push(`<p>First version: ${e.added.length} tools.</p>`);
  else {
    if (e.added.length) parts.push(`<p><b>Added:</b> ${e.added.map(t => toolLink(t, LIVE.has(t.slug))).join(', ')}</p>`);
    if (e.removed.length) parts.push(`<p><b>Removed:</b> ${e.removed.map(t => toolLink(t, LIVE.has(t.slug))).join(', ')}</p>`);
    if (e.changed.length) parts.push(`<ul>${e.changed.map(c => `<li>${toolLink(c, LIVE.has(c.slug))}: ${c.fields.map(f => `${esc(TRACKED[f.field])} changed from “${esc(show(f.from))}” to “${esc(show(f.to))}”`).join('; ')}</li>`).join('')}</ul>`);
    if (e.rechecked) parts.push(`<p>${e.rechecked === 1 ? '1 tool' : `${e.rechecked} tools`} re-checked against the docs.</p>`);
  }
  return `<li class="ix-entry"><h3><time datetime="${e.date}">${esc(dayLabelLong(noon(e.date)))}</time></h3>${parts.join('')}</li>`;
}

const METHOD = `<p class="tool-note">What a change means: our listing changed. That can be a correction, a re-check against the docs, or a change the maker made; we don't claim which. Free facts are re-read against each tool's official docs at least every 3 months, so a change can show up here up to 3 months after it happened. <a href="/how-we-check/">How we check tools</a>.</p>`;

export function renderIndex(now = Date.now()) {
  const c = indexCounts(TOOLS, now);
  const recent = ENTRIES.slice(-3).reverse();
  const months = reportMonths(now).reverse();
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Version ${esc(VERSION)} · free to reuse</span>
  <h1>The Free AI <em>Index</em></h1>
  <p>Every listed tool with its checked Free facts, as a dataset with versions and a change history. Each number below is counted from the data when the page loads.</p>
</section>
<section class="about" aria-labelledby="ix-now-h">
  <h2 id="ix-now-h">The Index today</h2>
  ${countsTable(c)}
</section>
<section class="about" aria-labelledby="ix-data-h">
  <h2 id="ix-data-h">Get the data</h2>
  <ul>
    <li><a href="${API_PATH}">${esc(API_PATH)}</a>: every tool and its facts, today's version. Fields are explained on <a href="/developers/">the API page</a>.</li>
    <li><a href="${INDEX_API_PATH}">${esc(INDEX_API_PATH)}</a>: every version: the date, tools added and removed, facts changed (old and new wording), tools re-checked, and the counts that day.</li>
  </ul>
  <p>Free, no key, no sign-up. If you quote a number, please link to this page and give the version date.</p>
</section>
<section class="about" aria-labelledby="ix-reports-h">
  <h2 id="ix-reports-h">State of Free AI, monthly</h2>
  <p><a href="/state-of-free-ai/"><b>State of Free AI: the key findings and charts</b></a>, free to quote and embed.</p>
  <ul>${months.map(m => `<li><a href="${INDEX_PATH}${m}/">${esc(monthName(m))}</a></li>`).join('')}</ul>
</section>
<section class="about" aria-labelledby="ix-recent-h">
  <h2 id="ix-recent-h">Latest changes</h2>
  <ol class="ix-log">${recent.map(e => entryHtml(e, e === ENTRIES[0])).join('')}</ol>
  <p><a href="${INDEX_PATH}changes/">Every version since ${esc(dayLabelLong(noon(ENTRIES[0].date)))}</a></p>
  ${METHOD}
</section>`;
  return layout({
    title: 'The Free AI Index: free AI tools, versioned | OpenOrbia',
    description: `${c.tools} free AI tools with checked Free facts, as a versioned dataset: ${c.card.no} need no card, ${c.localAI} work with local AI. Change history and monthly reports, free to reuse.`,
    path: INDEX_PATH,
    body,
  });
}

export function renderChanges() {
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${ENTRIES.length} versions</span>
  <h1>Free AI Index <em>changes</em></h1>
  <p>Every version of the tool list data, newest first: tools added and removed, Free facts that changed, and re-checks.</p>
</section>
<section class="about" aria-labelledby="ix-all-h">
  <h2 id="ix-all-h">All versions</h2>
  <ol class="ix-log">${[...ENTRIES].reverse().map(e => entryHtml(e, e === ENTRIES[0])).join('')}</ol>
  ${METHOD}
  <p><a href="${INDEX_PATH}">The Free AI Index</a> · <a href="/price-watch/">Price Watch: just the cost changes</a> · <a href="${INDEX_API_PATH}">This history as JSON</a></p>
</section>`;
  return layout({
    title: 'Free AI Index changes: every version | OpenOrbia',
    description: 'Every change to OpenOrbia’s tool list data: tools added and removed, Free facts changed with the old and new wording, and re-checks.',
    path: `${INDEX_PATH}changes/`,
    body,
  });
}

// One month: the counts at its end (or today, while it runs) beside the counts before it began, and every version in it
export function monthReport(month, now = Date.now()) {
  const start = Date.parse(`${month}-01T00:00:00Z`);
  const [y, m] = month.split('-').map(Number);
  const end = Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1);
  const inMonth = ENTRIES.filter(e => e.date.startsWith(month));
  const before = ENTRIES.filter(e => noon(e.date) < start).at(-1) || null;
  const running = now < end;
  const after = running ? { date: new Date(now).toISOString().slice(0, 10), counts: indexCounts(TOOLS, now) } : ENTRIES.filter(e => noon(e.date) < end).at(-1);
  const sum = k => inMonth.reduce((s, e) => s + e[k].length, 0);
  const fieldChanges = {};
  for (const e of inMonth) for (const c of e.changed) for (const f of c.fields) fieldChanges[f.field] = (fieldChanges[f.field] || 0) + 1;
  return { month, running, before, after, inMonth, added: sum('added'), removed: sum('removed'), changedTools: sum('changed'), rechecked: inMonth.reduce((s, e) => s + e.rechecked, 0), fieldChanges };
}

export function renderReport(month, now = Date.now()) {
  const r = monthReport(month, now);
  const name = monthName(month);
  const asOf = r.running ? `so far, as of ${dayLabelLong(now)}` : `at the end of ${name}`;
  const firstVersion = r.inMonth[0] === ENTRIES[0];
  const delta = (label, a, b) => (r.before ? `<li>${esc(label)}: ${number(a)} → ${number(b)}</li>` : '');
  const fields = Object.entries(r.fieldChanges).map(([k, n]) => `${TRACKED[k]}: ${n}`).join(' · ');
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>State of Free AI${r.running ? ' · month in progress' : ''}</span>
  <h1>State of Free AI: <em>${esc(name)}</em></h1>
  <p>What the Free AI Index counted ${esc(asOf)}, and what changed in the month. Every number comes from the Index data.</p>
</section>
<section class="about" aria-labelledby="rp-n-h">
  <h2 id="rp-n-h">The numbers, ${esc(asOf)}</h2>
  ${countsTable(r.after.counts)}
</section>
<section class="about" aria-labelledby="rp-c-h">
  <h2 id="rp-c-h">What changed in ${esc(name)}</h2>
  ${firstVersion ? `<p>The Index starts in ${esc(name)}: its first version, on ${esc(dayLabelLong(noon(ENTRIES[0].date)))}, listed ${ENTRIES[0].added.length} tools. There is no earlier month to compare with.</p>` : ''}
  ${r.before ? `<ul>
    ${delta('Tools listed', r.before.counts.tools, r.after.counts.tools)}
    ${delta('No card needed', r.before.counts.card.no, r.after.counts.card.no)}
    ${delta('Need a paid service', r.before.counts.paidService.required, r.after.counts.paidService.required)}
    ${delta('Work with local AI', r.before.counts.localAI, r.after.counts.localAI)}
  </ul>` : ''}
  <dl class="facts">
    <div><dt>Versions</dt><dd><b>${number(r.inMonth.length)}</b></dd></div>
    <div><dt>Tools added</dt><dd><b>${number(firstVersion ? r.added - ENTRIES[0].added.length : r.added)}</b>${firstVersion ? ' <span class="tool-note">after the first version</span>' : ''}</dd></div>
    <div><dt>Tools removed</dt><dd><b>${number(r.removed)}</b></dd></div>
    <div><dt>Listings with a Free fact changed</dt><dd><b>${number(r.changedTools)}</b>${fields ? ` <span class="tool-note">${esc(fields)}</span>` : ''}</dd></div>
    <div><dt>Re-checks against the docs</dt><dd><b>${number(r.rechecked)}</b></dd></div>
  </dl>
  ${r.inMonth.length ? `<h3>Each version</h3><ol class="ix-log">${[...r.inMonth].reverse().map(e => entryHtml(e, e === ENTRIES[0])).join('')}</ol>` : '<p>No versions this month.</p>'}
  ${METHOD}
  <p><a href="${INDEX_PATH}">The Free AI Index</a> · <a href="${INDEX_PATH}changes/">Every version</a> · <a href="${INDEX_API_PATH}">The data as JSON</a> · <a href="/feeds/changes.xml">Changes feed</a></p>
</section>`;
  return layout({
    title: `State of Free AI, ${name} | OpenOrbia Free AI Index`,
    description: `The OpenOrbia Free AI Index for ${name}: ${r.after.counts.tools} free AI tools, ${r.after.counts.card.no} with no card needed, and every change to the listings that month.`,
    path: `${INDEX_PATH}${month}/`,
    body,
  });
}

const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });

export const indexResponse = ({ now = Date.now() } = {}) => html(renderIndex(now));

// /free-ai-index/<page>/: "changes", or a month from the first version to now
export function indexPageResponse({ params, now = Date.now() }) {
  const p = String(params?.page || '');
  if (p === 'changes') return html(renderChanges());
  if (MONTH.test(p) && reportMonths(now).includes(p)) return html(renderReport(p, now));
  const body = layout({ title: 'Page not found | OpenOrbia', description: 'This page is not on OpenOrbia.', path: INDEX_PATH, noindex: true,
    body: `<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That page <em>is not here</em>.</h1>
<p>See <a href="${INDEX_PATH}">the Free AI Index</a>.</p></section>` });
  return new Response(body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export function indexApiResponse() {
  return new Response(JSON.stringify({ version: VERSION, docs: `https://www.openorbia.com${INDEX_PATH}`, about: HISTORY.about, tracked: TRACKED, entries: ENTRIES }, null, 1), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' },
  });
}
