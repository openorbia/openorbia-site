// /time-machine/: the OpenOrbia AI Time Machine (founder's request, 2026-12-26). Pick a date and see the free AI tool list as it was:
// which tools were listed, the list's numbers, and each tool's free facts on that day. /time-machine/<slug>/ shows one tool's facts
// through every version of the list.
//
// How it is built: the Free AI Index stores every version of the list since the record starts (data/free-ai-index.json), with the
// added and removed tools and every change to the tracked facts (old and new value). A tool's facts on a past date are its facts
// today with every later change undone. Nothing is guessed: before a tool was listed it shows "not listed yet", and tools that have
// left the list show only when they left (we keep no facts for them). Only the tracked facts can travel back: free tier, card, paid
// service, license, setup, where your data goes, and the catch. Exact prices, usage limits and privacy policies are not tracked.

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { TOOLS, toolBySlug } from '../public/assets/tools.js';
import { TRACKED, trackedValue } from './free-ai-index-data.js';
import { formatChecked } from '../public/assets/facts.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

export const TM_PATH = '/time-machine/';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const FIELDS = Object.keys(TRACKED);
const entries = (h = HISTORY) => h.entries || [];
export const versions = (h = HISTORY) => entries(h).map(e => e.date);
export const firstDate = (h = HISTORY) => entries(h)[0]?.date;

// The latest version on or before a date (null before the record starts)
export function versionOn(date, h = HISTORY) {
  if (!ISO.test(date || '')) return null;
  return [...entries(h)].reverse().find(e => e.date <= date) || null;
}

// When a tool joined the list, from the versions (null if it was listed before the record starts: the first version lists everything)
export const listedOn = (slug, h = HISTORY) => entries(h).find(e => (e.added || []).some(a => a.slug === slug))?.date || null;

// A tool's tracked facts on a date: { listed: false } before it was listed, else { listed: true, facts: { field: value } }
export function factsOn(tool, date, h = HISTORY) {
  const v = versionOn(date, h);
  if (!v) return { listed: false };
  const joined = listedOn(tool.slug, h);
  if (joined && joined > v.date) return { listed: false };
  const facts = Object.fromEntries(FIELDS.map(f => [f, trackedValue(tool, f)]));
  for (const e of [...entries(h)].reverse()) {
    if (e.date <= v.date) break;
    for (const c of (e.changed || []).filter(c => c.slug === tool.slug)) for (const ch of c.fields) facts[ch.field] = ch.from;
  }
  return { listed: true, facts };
}

// One tool through every version: the versions where one of its facts changed, with the facts after that version
export function toolTimeline(tool, h = HISTORY) {
  const rows = [];
  for (const e of entries(h)) {
    const joined = (e.added || []).some(a => a.slug === tool.slug);
    const changed = (e.changed || []).filter(c => c.slug === tool.slug).flatMap(c => c.fields.map(f => f.field));
    if (joined || changed.length) rows.push({ date: e.date, joined, changed, facts: factsOn(tool, e.date, h).facts });
  }
  return rows;
}

// The tools listed on a version: today's tools that had joined by then, and tools that left later (name only)
export function listOn(date, h = HISTORY) {
  const v = versionOn(date, h);
  if (!v) return null;
  const live = TOOLS.filter(t => { const j = listedOn(t.slug, h); return !j || j <= v.date; });
  const leftLater = entries(h).filter(e => e.date > v.date).flatMap(e => (e.removed || []).map(r => ({ ...r, left: e.date })))
    .filter(r => { const j = listedOn(r.slug, h); return !j || j <= v.date; });
  return { version: v, live, leftLater };
}

const show = (field, v) => (v === null || v === undefined ? 'Not stated' : field === 'paidDeps' ? ({ none: 'None', optional: 'Optional', required: 'Required' }[v] || v) : field === 'cardRequired' ? ({ yes: 'Yes', no: 'No' }[v] || 'Not confirmed') : String(v));
const dateLabel = d => esc(formatChecked(d) || d);
const versionPicker = (selected, h = HISTORY) => `<form class="tm-pick" method="get" action="${TM_PATH}"><label for="tm-date">See the list as of</label>
  <select id="tm-date" name="date">${[...versions(h)].reverse().map(d => `<option value="${d}"${d === selected ? ' selected' : ''}>${dateLabel(d)}</option>`).join('')}</select>
  <button class="btn ghost" type="submit">Go</button></form>`;

export function renderTimeMachine(date, h = HISTORY) {
  const list = listOn(date, h) || listOn(versions(h).at(-1), h);
  const v = list.version, latest = versions(h).at(-1);
  const c = v.counts;
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>AI Time Machine · record since ${dateLabel(firstDate(h))}</span>
  <h1>The AI <em>Time Machine</em></h1>
  <p>See the free AI tool list as it was on any date since our record starts: which tools were listed, and what their free plan, card, paid-service, license and data facts said then.</p>
  ${versionPicker(v.date, h)}
</section>
<section class="about" aria-labelledby="tm-sum-h">
  <h2 id="tm-sum-h">The list on ${dateLabel(v.date)}${v.date === latest ? ' (latest)' : ''}</h2>
  <ul>
    <li><b>${number(c.tools)}</b> tools listed · <b>${c.card.no}</b> needed no card · <b>${c.card.yes}</b> needed a card · <b>${c.paidService.required}</b> needed a paid service · <b>${c.openSource}</b> open source</li>
    ${v.date !== latest ? `<li>Compare: today the list has <b>${number(entries(h).at(-1).counts.tools)}</b> tools. <a href="/free-ai-index/changes/">Every change since</a></li>` : ''}
  </ul>
</section>
<section class="about" aria-labelledby="tm-list-h">
  <h2 id="tm-list-h">Tools listed then</h2>
  <details><summary>All ${number(list.live.length)} tools still listed today, with their facts on ${dateLabel(v.date)}</summary>
  <div class="dir-table-wrap"><table class="dir-table"><thead><tr><th scope="col">Tool</th><th scope="col">Free tier then</th><th scope="col">Card</th><th scope="col">Paid service</th></tr></thead>
  <tbody>${list.live.map(t => { const f = factsOn(t, v.date, h).facts; return `<tr><td><a href="${TM_PATH}${esc(t.slug)}/">${esc(t.name)}</a></td><td>${esc(show('freeTier', f.freeTier))}</td><td>${esc(show('cardRequired', f.cardRequired))}</td><td>${esc(show('paidDeps', f.paidDeps))}</td></tr>`; }).join('')}</tbody></table></div>
  </details>
  ${list.leftLater.length ? `<p>Also listed then, and removed later: ${list.leftLater.map(r => `${esc(r.name)} (removed ${dateLabel(r.left)})`).join(', ')}. We keep no facts for removed tools.</p>` : ''}
</section>
<section class="about cat-more" aria-labelledby="tm-how-h">
  <h2 id="tm-how-h">How the Time Machine works</h2>
  <p>Every version of the list is kept in the <a href="/free-ai-index/">Free AI Index</a>, with each change to a tool's facts and the old and new wording. A tool's facts on a past date are its facts today with every later change undone. Only these facts travel back: ${Object.values(TRACKED).map(esc).join(', ')}. We don't track exact prices, usage limits or privacy policies, so the Time Machine doesn't show them. A change means our listing changed after a check, not necessarily the day the maker changed it.</p>
</section>`;
  return layout({
    title: 'AI Time Machine: free AI tools on any past date | OpenOrbia',
    description: `See which free AI tools were listed on any date since ${firstDate(h)}, and what their free plan, card, paid-service and license facts said then.`,
    path: TM_PATH,
    body,
  });
}

export function renderToolTimeline(tool, h = HISTORY) {
  const rows = toolTimeline(tool, h), joined = listedOn(tool.slug, h);
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="${TM_PATH}">Time Machine</a><span aria-hidden="true">/</span><span>${esc(tool.name)}</span></nav>
<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>AI Time Machine</span>
  <h1>${esc(tool.name)} <em>through time</em></h1>
  <p>${joined ? `Listed on OpenOrbia since ${dateLabel(joined)}.` : `Listed since our record starts (${dateLabel(firstDate(h))}).`} ${rows.filter(r => r.changed.length).length ? 'Below: each version of the list where its free facts changed, and what they said after.' : 'Its tracked free facts have not changed since it was listed.'}</p>
  <p class="cat-how"><a href="/tool/${esc(tool.slug)}/">${esc(tool.name)} today</a> · <a href="/feeds/changes-${esc(tool.slug)}.xml">Alerts when it changes</a></p>
</section>
${rows.map(r => `<section class="about" aria-labelledby="tm-${r.date}">
  <h2 id="tm-${r.date}">${dateLabel(r.date)}${r.joined ? ': listed' : ''}</h2>
  ${r.changed.length ? `<p class="tool-note">Changed: ${r.changed.map(f => esc(TRACKED[f] || f)).join(', ')}</p>` : ''}
  <dl class="bl">${FIELDS.map(f => `<div><dt>${esc(TRACKED[f])}</dt><dd>${r.changed.includes(f) ? '<b>' : ''}${esc(show(f, r.facts[f]))}${r.changed.includes(f) ? '</b>' : ''}</dd></div>`).join('')}</dl>
</section>`).join('\n')}
<p class="tool-note">Only the tracked facts are kept through time. <a href="${TM_PATH}">How the Time Machine works</a></p>`;
  return layout({
    title: `${tool.name} free plan history | OpenOrbia`.slice(0, 70),
    description: `How ${tool.name}'s free tier, card, paid-service and license facts changed on OpenOrbia over time.`,
    path: `${TM_PATH}${tool.slug}/`,
    // SEO review 2026-12-27: one of these per tool (354) repeated the History list on its tool page, open to indexing but in no
    // sitemap. noindex keeps search engines on the tool page; links on the page are still followed.
    noindex: true,
    body,
  });
}

const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' };
export function timeMachineResponse({ request }) {
  const date = request ? new URL(request.url).searchParams.get('date') : null;
  const d = ISO.test(date || '') ? (date < firstDate() ? firstDate() : date) : versions().at(-1);
  return new Response(renderTimeMachine(d), { headers: HTML });
}
export function toolTimelineResponse({ params }) {
  const t = toolBySlug(String(params?.slug ?? ''));
  if (!t) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(renderToolTimeline(t), { headers: HTML });
}
