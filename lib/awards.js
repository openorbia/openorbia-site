// /best-of-2026/: OpenOrbia's yearly awards (founder's request, 2026-12-30), and /award-badge/<slug>.svg for their winners.
//
// Every launch of the year's Launch Weeks, ranked per audience by its final upvotes, exactly as each week is ranked (lib/results.js):
// most upvotes first, equal upvotes share a place, and a launch needs at least one upvote to place. Nothing is chosen by hand and
// nobody can pay for a place. Only closed weeks count, so a week still voting never moves the standings; until the year's last
// week closes the page says "standings so far", and the badge is a 404, so a badge never claims a place that isn't final.

import { esc, number, categoryName } from './html.js';
import { layout } from './layout.js';
import { SLUG_RE } from './launch-data.js';
import { listWeek } from './launches.js';
import { categoryCard, PODIUM } from './winners.js';
import { CATEGORY_ORDER } from './results.js';
import { launchClosesAt, dayLabelLong } from './time.js';
import { closesText } from './voting-window.js';
import { finalPage, closedWeekCount } from './final-cache.js';

const SITE = 'https://www.openorbia.com';
export const AWARD_YEAR = 2026;
export const AWARDS_PATH = `/best-of-${AWARD_YEAR}/`;
const launchUrl = slug => `${SITE}/launch/${encodeURIComponent(slug)}/`;
export const awardBadgeUrl = slug => `${SITE}/award-badge/${encodeURIComponent(slug)}.svg`;

// The year's weeks -> { weeks: [{ week, launch_date, closed }], closed: [...], final }
export async function yearWeeks(db, now, year = AWARD_YEAR) {
  const { results } = await db.prepare("SELECT launch_week AS week, MIN(launch_date) AS launch_date FROM launches WHERE launch_date LIKE ?1 GROUP BY launch_week ORDER BY launch_week").bind(`${year}-%`).all();
  const weeks = results.map(r => ({ ...r, closed: now >= launchClosesAt(r.launch_date) }));
  const closed = weeks.filter(w => w.closed);
  return { weeks, closed, final: weeks.length > 0 && closed.length === weeks.length };
}

// The closed weeks' launches together -> the top 3 per audience, the same podium rules as a week (lib/winners.js)
// Ranked by each launch's share of the upvotes in its own week and audience (founder's choice, 2026-12-30), so a quiet week's favourite
// competes fairly with a busy week's: raw upvotes gave every Small businesses place to the busiest week. Shares are compared exactly
// (votes x total, no rounding); equal shares share a place, the next place skips the places taken, ties are listed by name.
export async function yearPodiums(db, closed) {
  const all = [];
  for (const w of closed) {
    const rows = await listWeek(db, w.week);
    const totals = new Map();
    for (const l of rows) totals.set(l.category, (totals.get(l.category) || 0) + (l.votes || 0));
    for (const l of rows) all.push({ ...l, weekTotal: totals.get(l.category) || 0 });
  }
  return { podium: shareStandings(all), launches: all.length };
}

// -> the share as a whole-number percent for display ("34%"); ranks never use the rounded number
export const sharePercent = l => (l.weekTotal ? Math.round((100 * l.votes) / l.weekTotal) : 0);

export function shareStandings(launches) {
  const cmp = (a, b) => b.votes * a.weekTotal - a.votes * b.weekTotal;   // > 0 when b's share is larger
  const byName = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || (a.slug < b.slug ? -1 : 1);
  const cats = [...CATEGORY_ORDER, ...new Set(launches.map(l => l.category).filter(c => !CATEGORY_ORDER.includes(c)))];
  const out = [];
  for (const category of cats) {
    const list = launches.filter(l => l.category === category && l.votes > 0 && l.weekTotal > 0).sort((a, b) => cmp(a, b) || byName(a, b));
    const entries = [];
    let rank = 0;
    list.forEach((l, i) => { if (i === 0 || cmp(list[i - 1], l) !== 0) rank = i + 1; entries.push({ rank, launch: l }); });
    for (const e of entries) e.tied = entries.some(x => x !== e && x.rank === e.rank);
    const top = entries.filter(e => e.rank <= PODIUM).map(e => ({ ...e, launch: { ...e.launch, awardShare: sharePercent(e.launch) } }));
    if (top.length) out.push({ category, entries: top });
  }
  return out;
}

// The place of one launch in the final awards, or null (not final yet, or not in the top 3)
export async function awardPlace(db, slug, now) {
  const { closed, final } = await yearWeeks(db, now);
  if (!final) return null;
  const { podium } = await yearPodiums(db, closed);
  for (const p of podium) {
    const e = p.entries.find(x => x.launch.slug === slug);
    if (e) return { rank: e.rank, tied: e.tied, category: p.category };
  }
  return null;
}

const MEDAL = { 1: ['#ffe27a', '#ffb21f'], 2: ['#f1f4ff', '#a9b4d6'], 3: ['#ffc49b', '#d9814a'] };

// 260 x 56, the winner badge's look (lib/winners.js) with the year. System fonts and escaped text, so it loads nothing from outside.
export function awardBadgeSvg({ rank, tied, category }, year = AWARD_YEAR) {
  const [a, b] = MEDAL[rank] || MEDAL[3];
  const place = `${tied ? '=' : '#'}${rank}`;
  const label = `${place} ${categoryName(category)}`;
  const sub = `Best of ${year} · OpenOrbia`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="56" viewBox="0 0 260 56" role="img" aria-labelledby="at">
<title id="at">${esc(`${label}, ${sub}`)}</title>
<defs><linearGradient id="am" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect x=".75" y=".75" width="258.5" height="54.5" rx="14" fill="#0b1020" stroke="#c9a23a" stroke-width="1.5"/>
<circle cx="28" cy="28" r="15" fill="url(#am)"/>
<text x="28" y="33" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="13" font-weight="800" fill="#1a1300">${esc(place)}</text>
<text x="54" y="25" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="14" font-weight="700" fill="#f1f4ff">${esc(label)}</text>
<text x="54" y="42" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="11.5" fill="#ffd977">${esc(sub)}</text>
</svg>
`;
}

export const awardAlt = (place, year = AWARD_YEAR) => `${place.tied ? 'Tied for' : 'Number'} ${place.rank} in ${categoryName(place.category)}, OpenOrbia Best of ${year}`;
export const awardSnippets = (slug, alt) => ({
  markdown: `[![${alt}](${awardBadgeUrl(slug)})](${launchUrl(slug)})`,
  html: `<a href="${launchUrl(slug)}"><img src="${awardBadgeUrl(slug)}" alt="${esc(alt)}" width="260" height="56"></a>`,
});

const SVG_HEADERS = { 'content-type': 'image/svg+xml; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" };
const svgMissing = status => new Response('Not found', { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function awardBadgeResponse({ env, params, now = Date.now() }) {
  const m = /^([a-z0-9-]{1,64})\.svg$/.exec(String(params?.file ?? ''));
  if (!m || !SLUG_RE.test(m[1])) return svgMissing(404);
  if (!env.DB) return svgMissing(503);
  try {
    const place = await awardPlace(env.DB, m[1], now);
    if (!place) return svgMissing(404);
    return new Response(awardBadgeSvg(place), { status: 200, headers: { ...SVG_HEADERS, 'cache-control': 'public, max-age=86400' } });
  } catch {
    return svgMissing(503);
  }
}

// ---- the page ----

export function renderAwards({ weeks, closed, final, podium, launches, year = AWARD_YEAR }) {
  const last = weeks[weeks.length - 1];
  const winners = podium.reduce((n, p) => n + p.entries.length, 0);
  const status = final
    ? `<p class="hof-when"><b>Final results.</b> Every ${esc(year)} Launch Week has closed.</p>`
    : `<p class="hof-when"><b>Standings so far</b>, after ${number(closed.length)} of ${number(weeks.length)} Launch Weeks. ${last ? `The last ${esc(year)} week closes ${esc(dayLabelLong(launchClosesAt(last.launch_date)))} at ${esc(closesText(last.launch_date))}; its launches join then and the results become final.` : ''}</p>`;
  const stats = closed.length ? `<ul class="hof-stats"><li><b>${number(closed.length)}</b> Launch Week${closed.length === 1 ? '' : 's'}</li><li><b>${number(launches)}</b> launches</li><li><b>${number(winners)}</b> places</li><li><b>0</b> paid places</li></ul>` : '';
  const body = podium.length
    ? `<div class="hof-grid">\n    ${podium.map(p => categoryCard(p, true)).join('\n    ')}\n  </div>`
    : '<p class="empty">The standings appear when the first Launch Week of the year closes.</p>';
  const winnersNote = final
    ? `<p class="aw-note"><b>Winners:</b> your Best of ${esc(year)} badge is in your maker kit. It links to your launch page; showing it is optional and never affects anything on OpenOrbia.</p>`
    : `<p class="aw-note">Top 3 makers get a Best of ${esc(year)} badge in their maker kit once the results are final.</p>`;
  return layout({
    title: `Best of ${year}: the top free AI tools launched on OpenOrbia`,
    description: `OpenOrbia's Best of ${year}: the community's favourite free AI tools of the year for small businesses, job seekers, security teams and developers, ranked by each launch's share of its week's upvotes. Nobody can pay for a place.`,
    path: `/best-of-${year}/`,
    body: `<section class="lboard-hero hof-hero"><span class="badge"><i></i>Best of ${esc(year)}</span><h1>The best free AI tools of <em>${esc(year)}</em></h1>
<p>Every launch of OpenOrbia's ${esc(year)} Launch Weeks, ranked per audience by its share of the upvotes in its own week. So a quiet week's favourite competes fairly with a busy week's. Launches with the same share tie, and share a place. Nothing is picked by hand, and nobody can pay for a place.</p>${stats}</section>
<section class="hof-week" aria-labelledby="aw-h">
  <div class="hof-head"><h2 id="aw-h">Top 3 for each audience</h2>
  ${status}</div>
  ${body}
  <p class="aw-note">How the share works: a launch's final upvotes divided by all the upvotes cast for its audience in its Launch Week. Later weeks had more voters, so comparing shares keeps every week on equal footing. <a href="/how-voting-works/">How voting works</a> · <a href="/hall-of-fame/">Every weekly winner in the Hall of Fame</a></p>
  ${winnersNote}
</section>`,
  });
}

const HTML_HEADERS = { 'content-type': 'text/html; charset=utf-8' };

export async function awardsResponse({ env, now = Date.now(), waitUntil, cache, host } = {}) {
  if (!closedWeekCount(now)) return buildAwards({ env, now });
  return finalPage(AWARDS_PATH, () => buildAwards({ env, now }), { now, waitUntil, host, ...(cache !== undefined ? { cache } : {}) });
}

async function buildAwards({ env, now }) {
  const empty = { weeks: [], closed: [], final: false, podium: [], launches: 0 };
  if (!env.DB) return new Response(renderAwards(empty), { status: 200, headers: { ...HTML_HEADERS, 'cache-control': 'no-store' } });
  try {
    const yw = await yearWeeks(env.DB, now);
    const yp = await yearPodiums(env.DB, yw.closed);
    return new Response(renderAwards({ ...yw, ...yp }), { status: 200, headers: { ...HTML_HEADERS, 'cache-control': 'public, max-age=300' } });
  } catch {
    return new Response('The awards are unavailable right now.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }
}
