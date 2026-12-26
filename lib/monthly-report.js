// /price-watch/<yyyy-mm>/: the monthly AI tool transparency report (founder's request, 2026-12-26). One page per month that has a
// Free AI Index version, built only from that month's verified listing changes (lib/price-watch.js, data/free-ai-index.json).
//
// It reports what changed without saying more than the data shows:
//   - card and paid-service changes have a direction the docs confirm, so they are called "new requirement" or "requirement dropped"
//   - a changed free plan or license shows both wordings; it is never called a cut or an expansion
//   - a tool leaving the list is not reported as the tool removing its free plan
//   - API access is not tracked yet, and the page says so instead of guessing
// A month's page is final once the month is over; the current month says it is still in progress.

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { priceEvents, recentlyAdded, PRICE_WATCH_PATH } from './price-watch.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
export const monthPath = m => `${PRICE_WATCH_PATH}${m}/`;
export const monthName = m => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${m}-15T12:00:00Z`));

// Every month with at least one version after the first, newest first
export function reportMonths(history = HISTORY) {
  return [...new Set((history.entries || []).slice(1).map(e => e.date.slice(0, 7)))].sort().reverse();
}

const SECTIONS = [
  { id: 'card', title: 'Card requirements', test: e => e.field === 'cardRequired' },
  { id: 'paid', title: 'Paid service or API key requirements', test: e => e.field === 'paidDeps' },
  { id: 'free', title: 'Free plan changes', test: e => e.field === 'freeTier', note: 'Both wordings are shown. We don\'t call a change a cut or an expansion; read them and judge.' },
  { id: 'license', title: 'License changes', test: e => e.field === 'license' },
  { id: 'left', title: "Left OpenOrbia's list", test: e => !e.field, note: 'Leaving the list means it no longer meets our listing rule or we removed it; it is not a claim that the tool ended its free plan.' },
];

// month -> the report's data, or null for a month without versions
export function monthReport(month, history = HISTORY) {
  if (!MONTH_RE.test(month || '')) return null;
  const entries = (history.entries || []).filter((e, i) => i > 0 && e.date.startsWith(month));
  if (!entries.length) return null;
  const events = priceEvents(history).filter(e => e.date.startsWith(month));
  const money = events.filter(e => e.kind === 'money'), other = events.filter(e => e.kind === 'other');
  const before = [...(history.entries || [])].reverse().find(e => e.date < `${month}-01`) || history.entries[0];
  const after = entries[entries.length - 1];
  const added = recentlyAdded(history, 10000).filter(a => a.date.startsWith(month));
  const sections = SECTIONS.map(s => ({ ...s, items: money.filter(s.test) }));
  const tighter = money.filter(e => (e.field === 'cardRequired' && e.to === 'yes') || (e.field === 'paidDeps' && e.to === 'required')).length;
  const looser = money.filter(e => (e.field === 'cardRequired' && e.from === 'yes' && e.to === 'no') || (e.field === 'paidDeps' && e.from === 'required')).length;
  return { month, versions: entries.map(e => e.date), sections, other, added, tighter, looser, before: before.counts, after: after.counts, beforeDate: before.date, afterDate: after.date };
}

const item = ev => `<li><time datetime="${esc(ev.date)}">${esc(ev.date)}</time> · <b>${esc(ev.name)}</b>: ${esc(ev.headline)}${ev.field ? `<br><span class="tool-note">From “${esc(String(ev.from ?? 'not stated'))}” to “${esc(String(ev.to ?? 'not stated'))}”</span>` : ''}</li>`;

export function renderMonth(r, now = Date.now()) {
  const months = reportMonths(), i = months.indexOf(r.month);
  const open = new Date(now).toISOString().slice(0, 7) <= r.month;
  const row = (label, a, b) => `<tr><td>${label}</td><td>${a}</td><td>${b}</td></tr>`;
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Transparency report${open ? ' · month in progress' : ''}</span>
  <h1>Free AI tools in <em>${esc(monthName(r.month))}</em></h1>
  <p>What changed this month in the free AI tools OpenOrbia checks: card and paid-service requirements, free plans, licenses, and tools that joined or left the list. Every item is a change to our listing after a check against the tool's official docs.</p>
  <p class="cat-how"><a href="${PRICE_WATCH_PATH}">Price Watch</a> · <a href="/research/">OpenOrbia Research</a> · <a href="/feeds/changes.xml">Feed</a></p>
</section>
<section class="about" aria-labelledby="mr-sum-h">
  <h2 id="mr-sum-h">The month in short</h2>
  <ul>
    <li>New requirements (a card or a paid service now needed): <b>${r.tighter}</b> · Requirements dropped: <b>${r.looser}</b></li>
    <li>Free plan changes: <b>${r.sections.find(s => s.id === 'free').items.length}</b> · License changes: <b>${r.sections.find(s => s.id === 'license').items.length}</b> · Left the list: <b>${r.sections.find(s => s.id === 'left').items.length}</b></li>
    <li>Newly listed: <b>${number(r.added.length)}</b> · Other listing updates (catch, setup or data wording): <b>${number(r.other.length)}</b></li>
  </ul>
  <div class="dir-table-wrap"><table class="dir-table"><thead><tr><th scope="col">The list</th><th scope="col">${esc(r.beforeDate)}</th><th scope="col">${esc(r.afterDate)}</th></tr></thead><tbody>
  ${row('Tools listed', r.before.tools, r.after.tools)}
  ${row('No card needed', r.before.card.no, r.after.card.no)}
  ${row('Card needed', r.before.card.yes, r.after.card.yes)}
  ${row('Paid service needed', r.before.paidService.required, r.after.paidService.required)}
  ${row('Open source', r.before.openSource, r.after.openSource)}
  </tbody></table></div>
  <p class="tool-note">The list numbers change mostly because we list more tools; the sections below are changes to tools already listed.</p>
</section>
${r.sections.map(s => `<section class="about" aria-labelledby="mr-${s.id}-h">
  <h2 id="mr-${s.id}-h">${esc(s.title)}</h2>
  ${s.items.length ? `<ul>${s.items.map(item).join('')}</ul>` : '<p>None this month.</p>'}
  ${s.note && s.items.length ? `<p class="tool-note">${esc(s.note)}</p>` : ''}
</section>`).join('\n')}
${r.added.length ? `<section class="about" aria-labelledby="mr-new-h">
  <h2 id="mr-new-h">Newly listed</h2>
  <details><summary>${number(r.added.length)} tools joined the list</summary><ul>${r.added.map(a => `<li>${esc(a.name)}</li>`).join('')}</ul></details>
</section>` : ''}
<section class="about cat-more" aria-labelledby="mr-how-h">
  <h2 id="mr-how-h">What this report does and doesn't say</h2>
  <ul>
    <li>Each item is a change to OpenOrbia's listing after a check against the tool's official docs, on the date of the list version (${r.versions.map(esc).join(', ')}). We don't claim when or why the maker changed it.</li>
    <li>API access and usage limits are not tracked as separate facts yet, so this report doesn't cover them.</li>
    <li>Quote it freely with a link to this page (CC BY 4.0).</li>
  </ul>
  <p>${i < months.length - 1 ? `<a href="${monthPath(months[i + 1])}">← ${esc(monthName(months[i + 1]))}</a>` : ''}${i > 0 ? ` · <a href="${monthPath(months[i - 1])}">${esc(monthName(months[i - 1]))} →</a>` : ''}</p>
</section>`;
  return layout({
    title: `Free AI tools transparency report, ${monthName(r.month)} | OpenOrbia`,
    description: `What changed in ${monthName(r.month)}: card and paid-service requirements, free plans, licenses and tools leaving the list, from checks against official docs.`,
    path: monthPath(r.month),
    body,
  });
}

// The list of months on /price-watch/
export const monthLinks = () => reportMonths().map(m => `<a href="${monthPath(m)}">${esc(monthName(m))}</a>`).join(' · ');

export function monthResponse({ params, now = Date.now() }) {
  const r = monthReport(String(params?.month ?? ''));
  if (!r) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(renderMonth(r, now), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
