// /best-of-2026/: OpenOrbia's yearly awards (founder's request, 2026-12-30), and /award-badge/<slug>.svg for their winners.
//
// The year's Weekly champions: the #1 launch of each audience in every Launch Week of the year, honoured equally (founder's choice,
// 2026-12-30). Weeks are never compared with each other: raw upvotes favoured the busiest week, and a share of the week's votes
// gave 100% to a launch that was alone in its audience. Each #1 comes from that week's final ranks (lib/results.js, lib/winners.js):
// most upvotes first, equal upvotes share #1 (both are champions), and a launch needs at least one upvote. Nothing is chosen by hand
// and nobody can pay for a place. Only closed weeks count; until the year's last week closes the page says "so far" and the badge is
// a 404, so a badge never claims an award that isn't final.

import { esc, number, categoryName } from './html.js';
import { layout } from './layout.js';
import { SLUG_RE } from './launch-data.js';
import { listWeek } from './launches.js';
import { podiums, categoryCard } from './winners.js';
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

// The closed weeks -> champions per audience, in week order: { champions: [{ category, entries: [{ rank: 1, tied, launch }] }], launches }
export async function yearChampions(db, closed) {
  const byCat = new Map();
  let launches = 0;
  for (const w of closed) {
    const rows = await listWeek(db, w.week);
    launches += rows.length;
    for (const p of podiums(rows)) {
      const firsts = p.entries.filter(e => e.rank === 1).map(e => ({ ...e, launch: { ...e.launch, launch_week: e.launch.launch_week ?? w.week } }));
      if (!byCat.has(p.category)) byCat.set(p.category, []);
      byCat.get(p.category).push(...firsts);
    }
  }
  const cats = [...CATEGORY_ORDER, ...[...byCat.keys()].filter(c => !CATEGORY_ORDER.includes(c))];
  return { champions: cats.filter(c => byCat.has(c)).map(category => ({ category, entries: byCat.get(category) })), launches };
}

// A launch's award once final: { category, week, tied } when it was #1 of its audience in its week, else null
export async function awardPlace(db, slug, now) {
  const { closed, final } = await yearWeeks(db, now);
  if (!final) return null;
  const { champions } = await yearChampions(db, closed);
  for (const c of champions) {
    const e = c.entries.find(x => x.launch.slug === slug);
    if (e) return { category: c.category, week: e.launch.launch_week, tied: e.tied };
  }
  return null;
}

// 280 x 56, gold, like the winner badge (lib/winners.js). System fonts and escaped text, so it loads nothing from outside.
// Dark for dark sites and GitHub, light for white websites (added 2026-12-30: many makers' sites are white). The award leads,
// the audience and week follow.
const AWARD_THEMES = {
  dark: { bg: '#0b1020', title: '#f1f4ff', sub: '#ffd977' },
  light: { bg: '#ffffff', title: '#141a33', sub: '#8a6500' },
};
export function awardBadgeSvg({ category, week }, year = AWARD_YEAR, theme = 'dark') {
  const t = AWARD_THEMES[theme] || AWARD_THEMES.dark;
  const label = `Best of ${year} · OpenOrbia`;
  const sub = `${categoryName(category)} champion · Week ${week}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="56" viewBox="0 0 280 56" role="img" aria-labelledby="at">
<title id="at">${esc(`${label}: weekly champion, ${categoryName(category)}, Launch Week ${week}`)}</title>
<defs><linearGradient id="am" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#ffb21f"/></linearGradient></defs>
<rect x=".75" y=".75" width="278.5" height="54.5" rx="14" fill="${t.bg}" stroke="#c9a23a" stroke-width="1.5"/>
<circle cx="28" cy="28" r="15" fill="url(#am)"/>
<text x="28" y="33" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="13" font-weight="800" fill="#1a1300">#1</text>
<text x="54" y="25" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="14" font-weight="800" fill="${t.title}">${esc(label)}</text>
<text x="54" y="42" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="11" fill="${t.sub}">${esc(sub)}</text>
</svg>
`;
}

export const awardAlt = (place, year = AWARD_YEAR) => `OpenOrbia Best of ${year}: weekly champion in ${categoryName(place.category)}, Launch Week ${place.week}`;
const awardImg = (slug, theme) => `${awardBadgeUrl(slug)}${theme === 'light' ? '?theme=light' : ''}`;
export const awardSnippets = (slug, alt, theme = 'dark') => ({
  markdown: `[![${alt}](${awardImg(slug, theme)})](${launchUrl(slug)})`,
  html: `<a href="${launchUrl(slug)}"><img src="${awardImg(slug, theme)}" alt="${esc(alt)}" width="280" height="56"></a>`,
});

const SVG_HEADERS = { 'content-type': 'image/svg+xml; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" };
const svgMissing = status => new Response('Not found', { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function awardBadgeResponse({ env, params, request, now = Date.now() }) {
  const theme = request && new URL(request.url).searchParams.get('theme') === 'light' ? 'light' : 'dark';
  const m = /^([a-z0-9-]{1,64})\.svg$/.exec(String(params?.file ?? ''));
  if (!m || !SLUG_RE.test(m[1])) return svgMissing(404);
  if (!env.DB) return svgMissing(503);
  try {
    const place = await awardPlace(env.DB, m[1], now);
    if (!place) return svgMissing(404);
    return new Response(awardBadgeSvg(place, AWARD_YEAR, theme), { status: 200, headers: { ...SVG_HEADERS, 'cache-control': 'public, max-age=86400' } });
  } catch {
    return svgMissing(503);
  }
}

// ---- the page ----

export function renderAwards({ weeks, closed, final, champions, launches, year = AWARD_YEAR }) {
  const last = weeks[weeks.length - 1];
  const count = champions.reduce((n, c) => n + c.entries.length, 0);
  const status = final
    ? `<p class="hof-when"><b>Final.</b> Every ${esc(year)} Launch Week has closed.</p>`
    : `<p class="hof-when"><b>So far</b>, after ${number(closed.length)} of ${number(weeks.length)} Launch Weeks. ${last ? `The last ${esc(year)} week closes ${esc(dayLabelLong(launchClosesAt(last.launch_date)))} at ${esc(closesText(last.launch_date))}; its champions join then and the awards become final.` : ''}</p>`;
  const stats = closed.length ? `<ul class="hof-stats"><li><b>${number(closed.length)}</b> Launch Week${closed.length === 1 ? '' : 's'}</li><li><b>${number(launches)}</b> launches</li><li><b>${number(count)}</b> champions</li><li><b>0</b> paid places</li></ul>` : '';
  const body = champions.length
    ? `<div class="hof-grid">\n    ${champions.map(c => categoryCard(c, true)).join('\n    ')}\n  </div>`
    : '<p class="empty">The champions appear when the first Launch Week of the year closes.</p>';
  const winnersNote = final
    ? `<p class="aw-note"><b>Champions:</b> your Best of ${esc(year)} badge is in your maker kit. It links to your launch page; showing it is optional and never affects anything on OpenOrbia.</p>`
    : `<p class="aw-note">Every champion gets a Best of ${esc(year)} badge in their maker kit once the awards are final.</p>`;
  return layout({
    title: `Best of ${year}: OpenOrbia's weekly champions, free AI tools`,
    description: `OpenOrbia's Best of ${year}: every Launch Week's #1 free AI tool in each audience, chosen by community upvotes. Nobody can pay for a place.`,
    path: `/best-of-${year}/`,
    body: `<section class="lboard-hero hof-hero"><span class="badge"><i></i>Best of ${esc(year)}</span><h1>The ${esc(year)} <em>weekly champions</em></h1>
<p>The #1 launch for each audience in every OpenOrbia Launch Week of ${esc(year)}, chosen by community upvotes and honoured equally. Weeks are not ranked against each other, because some weeks had far more voters than others. Nothing is picked by hand, and nobody can pay for a place.</p>${stats}</section>
<section class="hof-week" aria-labelledby="aw-h">
  <div class="hof-head"><h2 id="aw-h">Champions by audience</h2>
  ${status}</div>
  ${body}
  <p class="aw-note">A launch is a champion when it finished #1 in its audience in its Launch Week. Launches tied for #1 are both champions. <a href="/how-voting-works/">How voting works</a> · <a href="/2026/">The year in numbers</a> · <a href="/hall-of-fame/">Every week's top 3 in the Hall of Fame</a></p>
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
  const empty = { weeks: [], closed: [], final: false, champions: [], launches: 0 };
  if (!env.DB) return new Response(renderAwards(empty), { status: 200, headers: { ...HTML_HEADERS, 'cache-control': 'no-store' } });
  try {
    const yw = await yearWeeks(env.DB, now);
    const yc = await yearChampions(env.DB, yw.closed);
    return new Response(renderAwards({ ...yw, ...yc }), { status: 200, headers: { ...HTML_HEADERS, 'cache-control': 'public, max-age=300' } });
  } catch {
    return new Response('The awards are unavailable right now.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }
}
