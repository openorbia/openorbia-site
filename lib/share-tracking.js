// Did the makers really share their launch? (founder's request, 2026-12-28.) Two counts per launch per day, shown at /admin/#shares:
//
// - 'visit': someone arrived at /launch/<slug>/ from outside the site. The source is the place: 'x', 'linkedin', 'reddit',
//   'facebook', 'bluesky', 'hackernews', 'search', 'other' (a site not in that list: its hostname), or the kit's own tag
//   (?via=x / ?via=linkedin, on the ready-to-post text in the maker kit) when there is no referrer.
// - 'badge': the live badge (/live-badge/<slug>.svg) was shown on a website. The source is that site's hostname, or 'github'
//   for a README (GitHub's image proxy loads it, with no referrer).
//
// What is stored: the launch, the day (Pacific time, like the click counts), the kind, the source and a count. A source is a place or
// a website's hostname, never a page path, query or anything about the person: no address, no browser, no cookie. Visits from
// openorbia.com itself are not counted (the kit page shows the badge too), nor are crawlers. Rows older than KEEP_DAYS are deleted.
// Many apps (X and LinkedIn on phones) send no referrer, so a share can be missed: the counts show sharing, not prove its absence.
// Until the table exists (`Database upgrade`), it does nothing.

import { pacificDay } from './time.js';

export const KEEP_DAYS = 90;
export const SOURCE_MAX = 64;
export const REF_TAGS = ['x', 'linkedin', 'reddit', 'newsletter'];
const NO_TABLE = /no such table/i;
const BOT = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python|headless|facebookexternalhit|embedly|whatsapp|telegram|discord|slack/i;
const OWN = /(^|\.)(openorbia\.com|openorbia\.pages\.dev)$/;

// hostname -> place. A hostname not listed is kept as it is (a website, not a person).
const PLACES = [
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, 'x'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)(reddit\.com|redd\.it)$/, 'reddit'],
  [/(^|\.)(facebook\.com|fb\.me|instagram\.com|threads\.net)$/, 'facebook'],
  [/(^|\.)(bsky\.app)$/, 'bluesky'],
  [/(^|\.)(news\.ycombinator\.com)$/, 'hackernews'],
  [/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com|yandex\.[a-z]+|ecosia\.org|search\.brave\.com)$/, 'search'],
  [/(^|\.)(github\.com|githubusercontent\.com)$/, 'github'],
];

// A Referer header -> a hostname we may store ('' for none, our own site, or anything that isn't a plain hostname)
export function refHost(referer) {
  let u;
  try { u = new URL(String(referer || '')); } catch { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  if (!host || OWN.test(host) || host === 'localhost' || /^[\d.]+$|:/.test(host) || !/^[a-z0-9.-]+$/.test(host) || !host.includes('.')) return '';
  return host.slice(0, SOURCE_MAX);
}
export const placeOf = host => { for (const [re, p] of PLACES) if (re.test(host)) return p; return host; };

const isBot = ua => BOT.test(ua || '');

// The launch page request -> its source, or '' when it isn't counted
export function visitSource(request) {
  if (!request || request.method !== 'GET' || isBot(request.headers.get('user-agent'))) return '';
  const referer = request.headers.get('referer');
  const host = refHost(referer);
  if (host) return placeOf(host);
  if (referer && !host) return '';                                  // from our own site (or not a real referrer): not a share
  const tag = String(new URL(request.url).searchParams.get('via') || '').toLowerCase();
  return REF_TAGS.includes(tag) ? tag : '';
}

// The live badge request -> the site showing it, or '' when it isn't counted
export function badgeSource(request) {
  if (!request || request.method !== 'GET') return '';
  const ua = request.headers.get('user-agent') || '';
  if (/github-camo/i.test(ua)) return 'github';
  if (isBot(ua)) return '';
  const host = refHost(request.headers.get('referer'));
  return host ? (placeOf(host) === 'github' ? 'github' : host) : '';
}

// Add one. Never throws: a failure here must not break the page.
export async function recordShare(db, slug, kind, source, now = Date.now(), random = Math.random) {
  if (!db || !slug || !source || !['visit', 'badge'].includes(kind)) return false;
  try {
    const stmts = [db.prepare('INSERT INTO share_counts (slug, day, kind, source, count) VALUES (?, ?, ?, ?, 1) ON CONFLICT(slug, day, kind, source) DO UPDATE SET count = count + 1')
      .bind(slug, pacificDay(now), kind, String(source).slice(0, SOURCE_MAX))];
    if (random() < 0.02) stmts.push(db.prepare('DELETE FROM share_counts WHERE day < ?').bind(pacificDay(now - KEEP_DAYS * 864e5)));
    await db.batch(stmts);
    return true;
  } catch (e) {
    if (!NO_TABLE.test(String(e && e.message))) console.error(`share not recorded: ${e && e.message}`);
    return false;
  }
}

// Count in the background when the platform lets us (waitUntil), so the page never waits for it
export function countShare(ctx, slug, kind, source) {
  if (!source || !ctx?.env?.DB) return;
  const p = recordShare(ctx.env.DB, slug, kind, source);
  if (typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
}

// GET /api/admin/shares: per launch, the last 30 days. Launches of the latest weeks first; within a launch, the busiest source first.
export async function shareList(db, now = Date.now()) {
  try {
    const { results } = await db.prepare(`SELECT s.slug, l.name, l.launch_week, s.kind, s.source, SUM(s.count) AS n, MAX(s.day) AS last_day
      FROM share_counts s LEFT JOIN launches l ON l.slug = s.slug WHERE s.day >= ?
      GROUP BY s.slug, s.kind, s.source ORDER BY l.launch_week DESC, s.slug, n DESC LIMIT 2000`).bind(pacificDay(now - 30 * 864e5)).all();
    const by = new Map();
    for (const r of results) {
      if (!by.has(r.slug)) by.set(r.slug, { slug: r.slug, name: r.name || r.slug, week: Number(r.launch_week) || null, visits: {}, badges: {}, last_day: r.last_day });
      const e = by.get(r.slug);
      (r.kind === 'badge' ? e.badges : e.visits)[r.source] = Number(r.n) || 0;
      if (r.last_day > e.last_day) e.last_day = r.last_day;
    }
    return { launches: [...by.values()] };
  } catch (e) {
    if (NO_TABLE.test(String(e && e.message))) return { launches: [], missing: true };
    throw e;
  }
}
