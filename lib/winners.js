// Winners of each Launch Week: the top 3 per category once voting has closed.
//
// - /winner-badge/<slug>.svg: a badge for a launch that finished in the top 3 of its category ("#1 Job seekers · Launch Week 1").
//   Only once its week has closed, and only for ranks 1 to 3; anything else is a 404, so a badge can never claim a place it didn't win.
//   Ranks come from lib/results.js, so ties share a place ("=2") exactly as on the results page.
// - /hall-of-fame/: every closed week's top 3 per category, newest week first, each linking to the launch and the full results.

import { esc, number, categoryName, CATEGORY_COLORS } from './html.js';
import { logo } from './pages.js';
import { layout } from './layout.js';
import { SLUG_RE } from './launch-data.js';
import { getLaunch, listWeek } from './launches.js';
import { rankByCategory, rankText, rankAria } from './results.js';
import { launchOpensAt, launchClosesAt, dayLabelLong } from './time.js';
import { closesText } from './voting-window.js';
import { finalPage, closedWeekCount } from './final-cache.js';

const SITE = 'https://www.openorbia.com';
export const PODIUM = 3;
export const winnerBadgeUrl = slug => `${SITE}/winner-badge/${encodeURIComponent(slug)}.svg`;
const launchUrl = slug => `${SITE}/launch/${encodeURIComponent(slug)}/`;

// launches of one week -> the top 3 per category: [{ category, entries: [{ rank, tied, launch }] }]. A launch needs at least one
// upvote to place (2026-12-25: a week with no votes listed every launch as a tied #1 winner, trophy and badge included).
export const podiums = launches => rankByCategory(launches)
  .map(({ category, entries }) => ({ category, entries: entries.filter(e => e.rank <= PODIUM && e.launch.votes > 0) }))
  .filter(p => p.entries.length);

// The place a launch finished in its category, or null when it isn't in the top 3
export function placeOf(launches, slug) {
  for (const p of podiums(launches)) {
    const e = p.entries.find(x => x.launch.slug === slug);
    if (e) return { rank: e.rank, tied: e.tied, category: p.category };
  }
  return null;
}

const MEDAL = { 1: ['#ffe27a', '#ffb21f'], 2: ['#f1f4ff', '#a9b4d6'], 3: ['#ffc49b', '#d9814a'] };

// The badge: 240 x 56, dark, with the place, the category and the week. Every text is escaped; the font stack is the system one,
// so the SVG needs nothing from outside (GitHub serves README images through its own proxy).
export function winnerBadgeSvg({ rank, tied, category, week }) {
  const [a, b] = MEDAL[rank] || MEDAL[3];
  const place = `${tied ? '=' : '#'}${rank}`;
  const label = `${place} ${categoryName(category)}`;
  const sub = `Launch Week ${week} · OpenOrbia`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="56" viewBox="0 0 240 56" role="img" aria-labelledby="wt">
<title id="wt">${esc(`${label}, ${sub}`)}</title>
<defs><linearGradient id="wm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect x=".75" y=".75" width="238.5" height="54.5" rx="14" fill="#0b1020" stroke="#3a4678" stroke-width="1.5"/>
<circle cx="28" cy="28" r="15" fill="url(#wm)"/>
<text x="28" y="33" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="13" font-weight="800" fill="#1a1300">${esc(place)}</text>
<text x="54" y="25" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="14" font-weight="700" fill="#f1f4ff">${esc(label)}</text>
<text x="54" y="42" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="11.5" fill="#9fb2ff">${esc(sub)}</text>
</svg>
`;
}

export const winnerSnippets = (slug, alt) => ({
  markdown: `[![${alt}](${winnerBadgeUrl(slug)})](${launchUrl(slug)})`,
  html: `<a href="${launchUrl(slug)}"><img src="${winnerBadgeUrl(slug)}" alt="${esc(alt)}" width="240" height="56"></a>`,
});
export const winnerAlt = (place, week) => `${place.tied ? 'Tied for' : 'Number'} ${place.rank} in ${categoryName(place.category)}, OpenOrbia Launch Week ${week}`;

// The place of one launch, but only once its week has closed: { place, week } or null
export async function finishedPlace(db, launch, now) {
  if (!launch || !(now >= launchClosesAt(launch.launch_date))) return null;
  const place = placeOf(await listWeek(db, launch.launch_week), launch.slug);
  return place ? { place, week: launch.launch_week } : null;
}

const SVG_HEADERS = { 'content-type': 'image/svg+xml; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" };
const svgMissing = status => new Response('Not found', { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function winnerBadgeResponse({ env, params, now = Date.now() }) {
  const m = /^([a-z0-9-]{1,64})\.svg$/.exec(String(params?.file ?? ''));
  if (!m || !SLUG_RE.test(m[1])) return svgMissing(404);
  if (!env.DB) return svgMissing(503);
  try {
    const launch = await getLaunch(env.DB, m[1]);
    const done = await finishedPlace(env.DB, launch, now);
    if (!done) return svgMissing(404);
    // the result of a closed week never changes, so the badge can be cached for a day
    return new Response(winnerBadgeSvg({ ...done.place, week: done.week }), { status: 200, headers: { ...SVG_HEADERS, 'cache-control': 'public, max-age=86400' } });
  } catch {
    return svgMissing(503);
  }
}

// ---- /hall-of-fame/ ----

export async function closedWeeks(db, now) {
  const { results } = await db.prepare('SELECT launch_week AS week, MIN(launch_date) AS launch_date FROM launches GROUP BY launch_week ORDER BY launch_week DESC').all();
  return results.filter(r => now >= launchClosesAt(r.launch_date));
}

// "Voting closed Sunday, Nov 29, 2026 at 11:59 PM Central. Final ranks." : the instant is the one lib/vote.js enforces, worded by
// lib/voting-window.js, so the page states exactly when a week's upvotes stopped counting
export const closedText = launchDate => `Voting closed ${dayLabelLong(launchClosesAt(launchDate))} at ${closesText(launchDate)}. Final ranks.`;

// The rank badge's classes: gold, silver and bronze for places 1 to 3 (a tie shares its place's medal, so "=2" is silver), none below.
// Each category's #1 also gets a 🏆 (aria-hidden: the rank's aria-label already says it); the word joiner U+2060 after it keeps it on
// the name's line in narrow rows.
export const MEDALS = { 1: 'medal-gold', 2: 'medal-silver', 3: 'medal-bronze' };
export const medalClass = rank => (MEDALS[rank] ? `res-rank medal ${MEDALS[rank]}` : 'res-rank');

// One winner: the medal shows the place alone ("1"), so it always fits the circle; a tie is said in words under the name and in the
// medal's aria-label. #1 of each category gets a larger logo, a gold frame and the 🏆.
const entryHtml = ({ rank, tied, launch }, showWeek = false) => `
      <li class="hof-entry${rank === 1 ? ' hof-first' : ''}"><span class="${medalClass(rank)}" aria-label="${rankAria({ rank, tied })}">${esc(rank)}</span>${logo(launch, 48)}<a class="hof-name" href="/launch/${esc(launch.slug)}/"><b>${rank === 1 ? '<span class="hof-trophy" aria-hidden="true">🏆</span>⁠' : ''}${esc(launch.name)}</b><span class="hof-tag">${esc(launch.tagline)}</span><span class="hof-meta"><span class="res-votes">${number(launch.votes)} upvote${launch.votes === 1 ? '' : 's'}</span>${tied ? '<span class="hof-tie">Tied</span>' : ''}${launch.awardShare !== undefined ? `<span class="hof-wk">${esc(launch.awardShare)}% of its week’s upvotes</span>` : ''}${showWeek ? `<span class="hof-wk">Launch Week ${esc(launch.launch_week)}</span>` : ''}</span></a></li>`;

// showWeek: the yearly awards (lib/awards.js) say which week each winner launched in
export const categoryCard = ({ category, entries }, showWeek = false) => {
  const [a, b] = CATEGORY_COLORS[category] || CATEGORY_COLORS.biz;
  return `<article class="hof-cat" style="--c1:${a};--c2:${b}"><h3>${esc(categoryName(category))}</h3>
    <ol class="hof-list">${entries.map(e => entryHtml(e, showWeek)).join('')}
    </ol></article>`;
};

export function renderHallOfFame({ weeks, next }) {
  const winners = weeks.reduce((n, w) => n + w.podium.reduce((m, p) => m + p.entries.length, 0), 0);
  const stats = weeks.length ? `<ul class="hof-stats"><li><b>${number(weeks.length)}</b> Launch Week${weeks.length === 1 ? '' : 's'}</li><li><b>${number(winners)}</b> winners</li><li><b>0</b> paid places</li></ul>` : '';
  const blocks = weeks.map(({ week, launchDate, podium }) => `<section class="hof-week" aria-labelledby="hof-${esc(week)}">
  <div class="hof-head"><h2 id="hof-${esc(week)}">Launch Week ${esc(week)} <span class="hof-date">${esc(dayLabelLong(launchOpensAt(launchDate)))}</span></h2>
  <p class="hof-when">${esc(closedText(launchDate))}</p></div>
  <div class="hof-grid">
    ${podium.map(p => categoryCard(p)).join('\n    ')}
  </div>
  <p class="back"><a href="/launches/week-${esc(week)}/results/">All Launch Week ${esc(week)} results →</a></p>
</section>`).join('\n');
  const empty = `<p class="empty">The first winners appear when Launch Week voting closes${next ? `, ${esc(dayLabelLong(launchClosesAt(next)))} at ${esc(closesText(next))}` : ''}. <a href="/launches/">See this week’s launches</a>.</p>`;
  return layout({
    title: 'Hall of Fame: every Launch Week winner | OpenOrbia',
    description: 'The top 3 free AI tools for each audience of every OpenOrbia Launch Week, ranked by community upvotes. Free to enter, with no paid rankings.',
    path: '/hall-of-fame/',
    body: `<section class="lboard-hero hof-hero"><span class="badge"><i></i>Hall of Fame</span><h1>Every Launch Week <em>winner</em></h1>
<p>The top 3 for each audience of every Launch Week, ranked by community upvotes. Launches with the same number of upvotes share a place. Nobody can pay for a place here.</p>${stats}</section>
${blocks || empty}`,
  });
}

const HTML_HEADERS = { 'content-type': 'text/html; charset=utf-8' };

// /hall-of-fame/ through the final-results cache (lib/final-cache.js) once at least one week has closed
export async function hallOfFameResponse({ env, now = Date.now(), waitUntil, cache, host } = {}) {
  if (!closedWeekCount(now)) return buildHallOfFame({ env, now });
  return finalPage('/hall-of-fame/', () => buildHallOfFame({ env, now }), { now, waitUntil, host, ...(cache !== undefined ? { cache } : {}) });
}

async function buildHallOfFame({ env, now }) {
  if (!env.DB) return new Response(renderHallOfFame({ weeks: [], next: null }), { status: 200, headers: { ...HTML_HEADERS, 'cache-control': 'no-store' } });
  try {
    const closed = await closedWeeks(env.DB, now);
    const weeks = [];
    for (const w of closed) weeks.push({ week: w.week, launchDate: w.launch_date, podium: podiums(await listWeek(env.DB, w.week)) });
    let next = null;
    if (!weeks.length) {
      const row = await env.DB.prepare('SELECT MIN(launch_date) AS launch_date FROM launches').first();
      next = row?.launch_date || null;
    }
    return new Response(renderHallOfFame({ weeks, next }), { status: 200, headers: { ...HTML_HEADERS, 'cache-control': weeks.length ? 'public, max-age=300' : 'no-store' } });
  } catch {
    return new Response('The Hall of Fame is unavailable right now.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }
}

