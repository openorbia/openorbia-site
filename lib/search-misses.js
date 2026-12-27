// Searches on /tools/ that found no exact match: which tasks people look for that the list doesn't cover yet, so the founder can add
// tools for real demand (an outside review, 2026-12-26). Shown at /admin/#searches.
//
// What is stored: the search words (lowercased, trimmed, at most TERM_MAX characters), the day (Pacific time, like the click counts), whether nothing matched
// ('none') or only close matches did ('close'), and a count. Nothing about the person: no address, no browser, no cookie. Words that
// look like personal details (an email address, a link, a long number) are never stored. Rows older than KEEP_DAYS are deleted.
// Only a search a person submits counts (GET /tools/?q=...); crawlers are skipped. Until the table exists (`Database upgrade`), it
// does nothing.

import { pacificDay } from './time.js';

export const TERM_MAX = 80;
export const KEEP_DAYS = 90;
const NO_TABLE = /no such table/i;
const BOT = /bot|crawl|spider|slurp|preview|fetch|monitor|curl|wget|python|headless/i;
const PERSONAL = /@|https?:|www\.|\.(com|net|org|io|ai|co)\b|\d{4,}/i;

// the words as typed -> what we store, or '' when it isn't stored (empty, or looks like personal details)
export function cleanTerm(q) {
  const t = String(q ?? '').toLowerCase().replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || PERSONAL.test(t)) return '';
  return t.slice(0, TERM_MAX).trim();
}

export const isBot = request => !request || BOT.test(request.headers.get('user-agent') || '');

// Record one search that matched nothing exactly. kind: 'none' | 'close'. Never throws: a failure here must not break the page.
export async function recordMiss(db, term, kind, now = Date.now(), random = Math.random) {
  if (!db || !term || !['none', 'close'].includes(kind)) return false;
  try {
    const day = pacificDay(now);
    const stmts = [db.prepare('INSERT INTO search_misses (term, day, kind, count) VALUES (?, ?, ?, 1) ON CONFLICT(term, day) DO UPDATE SET count = count + 1, kind = excluded.kind')
      .bind(term, day, kind)];
    if (random() < 0.02) stmts.push(db.prepare('DELETE FROM search_misses WHERE day < ?').bind(pacificDay(now - KEEP_DAYS * 864e5)));
    await db.batch(stmts);
    return true;
  } catch (e) {
    if (!NO_TABLE.test(String(e && e.message))) console.error(`search miss not recorded: ${e && e.message}`);
    return false;
  }
}

// GET /api/admin/searches: the last 30 days, most-searched first
export async function missList(db, now = Date.now()) {
  try {
    const { results } = await db.prepare(`SELECT term, SUM(count) AS searches, MAX(day) AS last_day, MAX(kind = 'none') AS ever_none
      FROM search_misses WHERE day >= ? GROUP BY term ORDER BY searches DESC, last_day DESC LIMIT 200`).bind(pacificDay(now - 30 * 864e5)).all();
    return { terms: results.map(r => ({ term: r.term, searches: Number(r.searches) || 0, last_day: r.last_day, nothing: !!Number(r.ever_none) })) };
  } catch (e) {
    if (NO_TABLE.test(String(e && e.message))) return { terms: [], missing: true };
    throw e;
  }
}
