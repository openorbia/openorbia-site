// /2026/: OpenOrbia's 2026 in review (founder's request, 2026-12-30): a year-end page that newsletters and journalists writing
// roundups can quote and link to. Every number is counted, never typed in: launches and weekly champions from the database (the
// same counts as /best-of-2026/, lib/awards.js), the list and what "free" means from public/assets/tools.js (lib/state-of-free-ai.js,
// lib/freedom-index.js), and what changed from the Free AI Index history (lib/price-watch.js). It says "So far" until the last 2026
// Launch Week has closed, and the page is built from the same final-results cache as the awards (lib/final-cache.js).
import { esc, number, categoryName } from './html.js';
import { layout } from './layout.js';
import { AWARD_YEAR, AWARDS_PATH, yearWeeks, yearChampions } from './awards.js';
import { categoryCard } from './winners.js';
import { changesSince, STATE_PATH } from './state-of-free-ai.js';
import { findings, FREEDOM_PATH } from './freedom-index.js';
import { priceEvents, PRICE_WATCH_PATH } from './price-watch.js';
import { finalPage, closedWeekCount } from './final-cache.js';
import { toolBySlug } from '../public/assets/tools.js';
import { CONTACT_EMAIL } from './footer.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

export const REVIEW_PATH = `/${AWARD_YEAR}/`;
const HTML = { 'content-type': 'text/html; charset=utf-8' };
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);

// the Free AI Index facts for the year: tracked since, versions, and the money changes (newest first)
// The year's facts, as they stood at the end of that year: the list's counts come from the last Free AI Index version dated in the
// year, and the change counts stop there too, so the page doesn't drift once the next year's changes start (added 2026-12-30).
// Until the year ends that version is today's list. The Freedom Index grades are today's, and the page says so once the year is over.
export function yearFacts(year = AWARD_YEAR, entries = HISTORY.entries) {
  const end = `${year}-12-31`;
  const inYear = entries.filter(e => e.date <= end);
  const last = inYear[inYear.length - 1];
  const c = last.counts;
  const ch = changesSince(inYear);
  const f = findings();
  const money = priceEvents().filter(e => e.kind === 'money' && e.date.startsWith(`${year}-`));
  return {
    since: ch.first, firstCount: ch.firstCount, versions: ch.versions, factChanges: ch.factChanges,
    asOf: last.date, closed: inYear.length < entries.length,
    tools: c.tools,
    noCard: c.card.no, cardRequired: c.card.yes,
    nothingPaid: c.paidService.none, paidOptional: c.paidService.optional, paidRequired: c.paidService.required,
    graded: f.n, fiveOfFive: (f.byScore.find(b => b.score === 5) || { n: 0 }).n,
    money, removed: money.filter(e => /^Removed/.test(e.headline)).length,
  };
}

export function renderReview({ weeks, closed, final, champions, launches }, facts = yearFacts(), year = AWARD_YEAR) {
  const champs = champions.reduce((n, c) => n + c.entries.length, 0);
  const when = final ? `<b>Final.</b> Every ${esc(year)} Launch Week has closed.` : `<b>So far</b>, after ${number(closed.length)} of ${number(weeks.length)} ${esc(year)} Launch Weeks. This page updates when the last one closes.`;
  const stat = (n, label) => `<li><b>${esc(n)}</b> ${esc(label)}</li>`;
  const moneyList = facts.money.length
    ? `<ul class="yr-changes">${facts.money.map(e => `<li><time datetime="${esc(e.date)}">${esc(e.date)}</time> ${toolBySlug(e.slug) ? `<a href="/tool/${esc(e.slug)}/">${esc(e.name)}</a>` : esc(e.name)}: ${esc(e.headline)}</li>`).join('')}</ul>`
    : '<p class="empty">No changes to free plans, cards, paid parts or licenses this year.</p>';
  const body = `<section class="lboard-hero hof-hero yr-hero"><span class="badge"><i></i>${esc(year)} in review</span>
<h1>OpenOrbia’s ${esc(year)}, <em>in numbers</em></h1>
<p>The year in free AI tools on OpenOrbia: what launched, what the community voted to the top, what “free” really meant, and which free plans changed. Every number on this page is counted from OpenOrbia’s own data, and nothing is picked by hand.</p>
<p class="hof-when">${when}</p>
<ul class="hof-stats yr-stats">
${stat(number(closed.length), `Launch Week${closed.length === 1 ? '' : 's'}`)}
${stat(number(launches), 'free tools launched')}
${stat(number(champs), 'weekly champions')}
${stat(number(facts.tools), 'tools checked against their docs')}
${stat(number(facts.factChanges), 'docs-checked fact changes')}
${stat('0', 'paid places')}
</ul>
</section>

<section class="hof-week" aria-labelledby="yr-champs-h">
  <div class="hof-head"><h2 id="yr-champs-h">The weekly champions</h2><p class="hof-when">#1 in each audience, each week, by community upvotes. <a href="${AWARDS_PATH}">Best of ${esc(year)}</a></p></div>
  ${champions.length ? `<div class="hof-grid">\n    ${champions.map(c => categoryCard(c, true)).join('\n    ')}\n  </div>` : '<p class="empty">The champions appear when the first Launch Week of the year closes.</p>'}
</section>

<section class="hof-week" aria-labelledby="yr-free-h">
  <div class="hof-head"><h2 id="yr-free-h">What “free” really meant</h2><p class="hof-when">Across the ${number(facts.tools)} tools on the list ${facts.closed ? `at the end of ${esc(year)}` : 'today'}. <a href="${STATE_PATH}">State of Free AI</a></p></div>
  <ul class="yr-facts">
    <li><b>${number(facts.noCard)}</b> (${pct(facts.noCard, facts.tools)}%) need no payment card. Only <b>${number(facts.cardRequired)}</b> say they require one.</li>
    <li><b>${number(facts.nothingPaid)}</b> need nothing paid at all, <b>${number(facts.paidOptional)}</b> are free with optional paid extras, and <b>${number(facts.paidRequired)}</b> need a paid service, such as your own AI key, to work.</li>
    <li>${facts.closed ? 'Today, ' : ''}<b>${number(facts.fiveOfFive)}</b> of the <b>${number(facts.graded)}</b> tools graded in the <a href="${FREEDOM_PATH}">AI Freedom Index</a> score 5 out of 5.</li>
  </ul>
</section>

<section class="hof-week" aria-labelledby="yr-changes-h">
  <div class="hof-head"><h2 id="yr-changes-h">Free plans that changed</h2><p class="hof-when">${number(facts.money.length)} changes to a free plan, card, paid part or license in ${esc(year)}${facts.removed ? `, including ${number(facts.removed)} tool${facts.removed === 1 ? '' : 's'} removed from the list` : ''}. <a href="${PRICE_WATCH_PATH}">Price Watch</a></p></div>
  ${moneyList}
  <p class="aw-note">A change means OpenOrbia’s listing changed after a check against the tool’s official docs. Wording-only edits are left out here.</p>
</section>

<section class="hof-week" aria-labelledby="yr-method-h">
  <h2 id="yr-method-h">How these numbers are counted</h2>
  <ul class="yr-facts">
    <li><b>Launches and champions</b> come from OpenOrbia’s ${esc(year)} Launch Weeks. A champion finished #1 in its audience in its week; ties are all champions.</li>
    <li><b>The list</b> is OpenOrbia’s list of free AI tools, not a random sample of all AI tools. It has been tracked since ${esc(facts.since)} (${number(facts.firstCount)} tools in the first version), across ${number(facts.versions)} versions of the <a href="/free-ai-index/">Free AI Index</a>.</li>
    <li><b>Quoting this page:</b> please link to it. The data is free to reuse with credit (CC BY 4.0), and questions go to <a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)}</a>.</li>
  </ul>
</section>`;
  return layout({
    title: `OpenOrbia’s ${year} in review: free AI tools in numbers`,
    description: `${year} on OpenOrbia: ${number(launches)} free AI tools launched, ${number(champs)} weekly champions chosen by upvotes, ${pct(facts.noCard, facts.tools)}% of listed tools need no card, and every free plan that changed.`,
    path: REVIEW_PATH, body,
  });
}

async function buildReview({ env, now }) {
  const empty = { weeks: [], closed: [], final: false, champions: [], launches: 0 };
  if (!env.DB) return new Response(renderReview(empty), { status: 200, headers: { ...HTML, 'cache-control': 'no-store' } });
  try {
    const yw = await yearWeeks(env.DB, now);
    const yc = await yearChampions(env.DB, yw.closed);
    return new Response(renderReview({ ...yw, ...yc }), { status: 200, headers: { ...HTML, 'cache-control': 'public, max-age=300' } });
  } catch {
    return new Response('The year in review is unavailable right now.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }
}

export async function reviewResponse({ env, now = Date.now(), waitUntil, cache, host } = {}) {
  if (!closedWeekCount(now)) return buildReview({ env, now });
  return finalPage(REVIEW_PATH, () => buildReview({ env, now }), { now, waitUntil, host, ...(cache !== undefined ? { cache } : {}) });
}

export { categoryName };
