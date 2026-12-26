// GET /api/pulse: the live vote pulse for /launches/ while a week is open (public/assets/launch.js polls it about once a minute, for up to 20 minutes a page view
// while the tab is visible). For each launch of the current week: its upvote count (the votes table only, exactly what the page shows)
// and its upvotes in the last hour, from which the "Trending" tag is given: the up to 3 launches with the most upvotes in the last hour,
// with at least TRENDING_MIN of them. Nothing about any voter is returned. Read-only; the answer is cached for 15 seconds at the edge.

import { currentWeek } from './launches.js';

export const TRENDING_MIN = 3;
export const TRENDING_MAX = 3;
const HOUR = 3600000;
const sqlTime = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');   // the votes.created_at format (datetime('now'), UTC)
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=15', 'x-content-type-options': 'nosniff' };

export async function pulse(db, now = Date.now()) {
  const week = await currentWeek(db, now);
  if (!week || !week.open || week.closed) return { ok: true, live: false, now, counts: {}, recent: {}, trending: [] };
  const { results } = await db.prepare(
    `SELECT l.slug AS slug, COUNT(v.voter_hash) AS n, COALESCE(SUM(v.created_at >= ?), 0) AS recent
       FROM launches l LEFT JOIN votes v ON v.launch_slug = l.slug WHERE l.launch_week = ? GROUP BY l.slug`
  ).bind(sqlTime(now - HOUR), week.week).all();
  const counts = {}, recent = {};
  for (const r of results) { counts[r.slug] = Number(r.n) || 0; recent[r.slug] = Number(r.recent) || 0; }
  const trending = Object.entries(recent).filter(([, n]) => n >= TRENDING_MIN).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, TRENDING_MAX).map(([s]) => s);
  return { ok: true, live: true, now, week: week.week, counts, recent, trending };
}

export async function pulseResponse({ request, env, now = Date.now(), cache = globalThis.caches?.default }) {
  if (!env.DB) return new Response(JSON.stringify({ ok: false, error: 'Unavailable.' }), { status: 503, headers: { ...HEADERS, 'cache-control': 'no-store' } });
  const key = new Request(new URL('/api/pulse', request.url).toString());
  if (cache) { const hit = await cache.match(key); if (hit) return hit; }
  try {
    const res = new Response(JSON.stringify(await pulse(env.DB, now)), { headers: HEADERS });
    if (cache) await cache.put(key, res.clone());
    return res;
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Unavailable.' }), { status: 500, headers: { ...HEADERS, 'cache-control': 'no-store' } });
  }
}
