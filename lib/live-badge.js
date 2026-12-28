// /live-badge/<slug>.svg: a badge that follows a launch through its week, for the maker's README or website (founder's request,
// 2026-12-24). It changes by itself:
//
// - lineup announced, voting not open yet: "Launching Mon, Dec 28" with the week number
// - voting open: "Live now", the launch's current rank in its category and its upvotes, with a pulsing dot (cached 5 minutes)
// - voting closed: the final rank and upvotes (gold, silver or bronze for a top 3 place), cached for a day
//
// Before the lineup is announced (the Wednesday before launch day) it is a 404, so a badge never shows a lineup early. Ranks come from
// lib/results.js, the same ones the leaderboard and results page show, so a badge never claims more than the site does. The badge
// never asks for upvotes. Every text is escaped and the font stack is the system one, so the SVG loads nothing from outside.

import { esc, number, categoryName } from './html.js';
import { SLUG_RE } from './launch-data.js';
import { getLaunch, listWeek } from './launches.js';
import { rankByCategory } from './results.js';
import { countShare, badgeSource } from './share-tracking.js';
import { launchOpensAt, launchClosesAt, lineupAnnouncedAt } from './time.js';

const SITE = 'https://www.openorbia.com';
export const LIVE_H = 56;
// the width follows the text (system fonts, so a generous estimate per character), never under 220
export const liveWidth = state => Math.max(220, Math.ceil(56 + Math.max(state.title.length * 7.5, state.sub.length * 6.2) + 16));
export const liveBadgeUrl = (slug, theme = 'dark') => `${SITE}/live-badge/${encodeURIComponent(slug)}.svg${theme === 'light' ? '?theme=light' : ''}`;
const launchUrl = slug => `${SITE}/launch/${encodeURIComponent(slug)}/`;

// launch row + its week's launches + now -> what the badge says: { phase, title, sub, rank?, tied?, votes? } or null (not shown yet)
export function liveState(launch, weekLaunches, now) {
  if (!launch) return null;
  const opensAt = launchOpensAt(launch.launch_date), closesAt = launchClosesAt(launch.launch_date);
  if (Number.isNaN(opensAt) || now < lineupAnnouncedAt(launch.launch_date)) return null;
  const week = `Launch Week ${launch.launch_week}`;
  if (now < opensAt) {
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Chicago' }).format(opensAt);
    return { phase: 'soon', title: `Launching ${day}`, sub: `${week} · OpenOrbia` };
  }
  let place = null;
  for (const { category, entries } of rankByCategory(weekLaunches)) {
    const e = entries.find(x => x.launch.slug === launch.slug);
    if (e) place = { rank: e.rank, tied: e.tied, category, votes: e.launch.votes };
  }
  const votes = place ? place.votes : launch.votes || 0;
  const rankLine = place ? `#${place.rank}${place.tied ? ' (tie)' : ''} in ${categoryName(place.category)}` : categoryName(launch.category);
  const upvotes = `${number(votes)} upvote${votes === 1 ? '' : 's'}`;
  if (now < closesAt) return { phase: 'live', title: `${rankLine} · OpenOrbia`, sub: `Live now · ${upvotes} · ${week}`, ...(place || {}), votes };
  return { phase: 'done', title: `${rankLine} · OpenOrbia`, sub: `Final · ${upvotes} · ${week}`, ...(place || {}), votes };
}

const THEMES = {
  dark: { bg: '#0b1020', line: '#3a4678', title: '#f1f4ff', sub: '#9fb2ff', planet: ['#7cf3ff', '#7b5cff'] },
  light: { bg: '#ffffff', line: '#c9d1ea', title: '#0e1430', sub: '#4a5a9a', planet: ['#13b5d6', '#6a4cf0'] },
};
const MEDAL = { 1: ['#ffe27a', '#ffb21f'], 2: ['#f1f4ff', '#a9b4d6'], 3: ['#ffc49b', '#d9814a'] };
const FONT = 'system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif';

// The SVG: an orbit mark on the left (a medal for a final top 3 place), a pulsing green dot while voting is open, two lines of text
export function liveBadgeSvg(state, theme = 'dark') {
  const t = THEMES[theme] || THEMES.dark;
  const medal = state.phase === 'done' && MEDAL[state.rank] && !(state.tied && state.rank > 3) ? MEDAL[state.rank] : null;
  const [a, b] = medal || t.planet;
  const mark = medal
    ? `<circle cx="28" cy="28" r="15" fill="url(#lg)"/><text x="28" y="33" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="800" fill="#1a1300">#${esc(state.rank)}</text>`
    : `<ellipse cx="28" cy="28" rx="17" ry="7" fill="none" stroke="url(#lg)" stroke-width="1.6" transform="rotate(-20 28 28)" opacity=".85"/><circle cx="28" cy="28" r="8.5" fill="url(#lg)"/>`
      + (state.phase === 'live' ? `<circle cx="44" cy="15" r="4" fill="#33e08a"><animate attributeName="opacity" values="1;.35;1" dur="1.6s" repeatCount="indefinite"/></circle>` : '');
  const label = `${state.title}, ${state.sub}`;
  const W = liveWidth(state);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${LIVE_H}" viewBox="0 0 ${W} ${LIVE_H}" role="img" aria-labelledby="lt">
<title id="lt">${esc(label)}</title>
<defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect x=".75" y=".75" width="${W - 1.5}" height="${LIVE_H - 1.5}" rx="14" fill="${t.bg}" stroke="${t.line}" stroke-width="1.5"/>
${mark}
<text x="56" y="25" font-family="${FONT}" font-size="13.5" font-weight="700" fill="${t.title}">${esc(state.title)}</text>
<text x="56" y="42" font-family="${FONT}" font-size="11" fill="${t.sub}">${esc(state.sub)}</text>
</svg>
`;
}

export const liveAlt = 'OpenOrbia Launch Week badge with live rank and upvotes';
export const liveSnippets = (slug, theme = 'dark') => ({
  markdown: `[![${liveAlt}](${liveBadgeUrl(slug, theme)})](${launchUrl(slug)})`,
  html: `<a href="${launchUrl(slug)}"><img src="${liveBadgeUrl(slug, theme)}" alt="${esc(liveAlt)}" height="${LIVE_H}"></a>`,
});

const SVG_HEADERS = { 'content-type': 'image/svg+xml; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" };
const missing = status => new Response('Not found', { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
// how long a badge may be cached: a few minutes while it can change, a day once its week is over (or before it opens: it says a date)
export const CACHE = { soon: 'public, max-age=3600', live: 'public, max-age=300', done: 'public, max-age=86400' };

export async function liveBadgeResponse({ env, params, request, waitUntil, now = Date.now() }) {
  const m = /^([a-z0-9-]{1,64})\.svg$/.exec(String(params?.file ?? ''));
  if (!m || !SLUG_RE.test(m[1])) return missing(404);
  if (!env.DB) return missing(503);
  const theme = request && new URL(request.url).searchParams.get('theme') === 'light' ? 'light' : 'dark';
  try {
    const launch = await getLaunch(env.DB, m[1]);
    if (!launch) return missing(404);
    const state = liveState(launch, now >= launchOpensAt(launch.launch_date) ? await listWeek(env.DB, launch.launch_week) : [], now);
    if (!state) return missing(404);
    countShare({ env, waitUntil }, launch.slug, 'badge', badgeSource(request));   // which site shows it (lib/share-tracking.js)
    return new Response(liveBadgeSvg(state, theme), { status: 200, headers: { ...SVG_HEADERS, 'cache-control': CACHE[state.phase] } });
  } catch {
    return missing(503);
  }
}
