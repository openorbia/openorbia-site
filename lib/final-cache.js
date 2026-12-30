// Final results never change once a Launch Week's voting has closed, so the pages that show them (/hall-of-fame/ and
// /launches/week-N/results/) are kept in Cloudflare's edge cache instead of counting every vote again on each visit.
//
// On 2026-12-25 the free daily database reads ran out and /hall-of-fame/ answered 503 for a day (issue #392). Now:
//   - a fresh copy is served from the cache for FRESH_SECONDS, so most visits read nothing from the database;
//   - a "last good" copy is kept for KEEP_SECONDS, and served only when the database can't answer, so a final page stays up.
// The cache key includes how many weeks have closed, worked out from data/launches.json (no database), so a newly closed week gets
// a new key on its own. The Cache API is per data center and free (Cloudflare docs, Workers > Runtime APIs > Cache).

import data from '../data/launches.json' with { type: 'json' };
import { launchClosesAt } from './time.js';
import { BUILD_ID } from './build-id.js';

export const FRESH_SECONDS = 6 * 3600;      // an admin vote correction after the close shows within 6 hours
export const KEEP_SECONDS = 30 * 86400;
const ORIGIN = 'https://www.openorbia.com';

// the launch date of each week in the data file -> how many have closed by `now`
export function closedWeekCount(now = Date.now(), launches = data.launches) {
  const dates = new Map();
  for (const l of launches || []) if (l && !l.sample && Number.isInteger(l.launch_week) && l.launch_date) dates.set(l.launch_week, l.launch_date);
  return [...dates.values()].filter(d => now >= launchClosesAt(d)).length;
}
export function weekClosed(week, now = Date.now(), launches = data.launches) {
  const l = (launches || []).find(x => x && !x.sample && x.launch_week === week && x.launch_date);
  return !!l && now >= launchClosesAt(l.launch_date);
}

// Serve `name` (a path) from the cache, or build it. build() -> Response; only a 200 is stored. A failed build (not 200, or a throw)
// falls back to the last good copy when there is one.
// `host` is the address the visitor asked for: each host keeps its own copies, so a preview deployment (which reads the preview
// database, with its sample launches) can never fill the live site's cache. On 2026-12-30 it did: /best-of-2026/ on
// www.openorbia.com showed the preview's sample launches, because both used the same cache key.
export async function finalPage(name, build, { now = Date.now(), cache = globalThis.caches && globalThis.caches.default, waitUntil, host = 'unknown' } = {}) {
  if (!cache) return build();
  const v = closedWeekCount(now);
  const h = encodeURIComponent(String(host).toLowerCase());
  const freshKey = new Request(`${ORIGIN}/__final${name}?closed=${v}&host=${h}&build=${encodeURIComponent(BUILD_ID)}`);
  // the last good copy is kept across deploys: it is only served when the database can't answer, and an older page beats none
  const keepKey = new Request(`${ORIGIN}/__final-keep${name}?closed=${v}&host=${h}`);
  const later = p => (typeof waitUntil === 'function' ? waitUntil(p) : p);
  try { const hit = await cache.match(freshKey); if (hit) return new Response(hit.body, hit); } catch { /* no cache: build */ }
  let res;
  try { res = await build(); } catch { res = null; }
  if (res && res.status === 200) {
    const body = await res.clone().text();
    const store = (key, seconds) => cache.put(key, new Response(body, { status: 200, headers: { 'content-type': res.headers.get('content-type') || 'text/html; charset=utf-8', 'cache-control': `public, max-age=${seconds}` } }));
    later(Promise.all([store(freshKey, FRESH_SECONDS), store(keepKey, KEEP_SECONDS)]).catch(() => {}));
    return res;
  }
  try {
    const kept = await cache.match(keepKey);
    if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': kept.headers.get('content-type') || 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  } catch { /* nothing kept */ }
  return res || new Response('Unavailable right now.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
