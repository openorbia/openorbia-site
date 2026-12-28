// Reading launches from D1.

import { launchOpensAt, launchClosesAt, lineupAnnouncedAt } from './time.js';
import { readSettings, isHidden } from './site-settings.js';

const COLUMNS = ['slug', 'name', 'tagline', 'description', 'category', 'repo_url', 'website_url', 'logo_url', 'screenshots', 'video_url',
  'maker_name', 'maker_links', 'maker_story', 'license', 'launch_week', 'launch_date', 'facts'].map(c => `l.${c}`).join(', ');
const WITH_VOTES = `${COLUMNS}, (SELECT COUNT(*) FROM votes v WHERE v.launch_slug = l.slug) AS votes`;

const parseList = s => {
  try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; }
};

const parseObject = s => {
  try { const v = JSON.parse(s); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
};

const shape = row => ({
  ...row,
  screenshots: parseList(row.screenshots),
  maker_links: parseList(row.maker_links),
  facts: parseObject(row.facts),
  votes: Number(row.votes || 0),
});

// A launch hidden from the admin dashboard (#site, lib/site-settings.js) reads as missing everywhere it is asked for by slug;
// `includeHidden` is for the admin pages only
export async function getLaunch(db, slug, { includeHidden = false } = {}) {
  const row = await db.prepare(`SELECT ${WITH_VOTES} FROM launches l WHERE l.slug = ?`).bind(slug).first();
  if (!row || (!includeHidden && isHidden(await readSettings(db), row.slug))) return null;
  return shape(row);
}

// One launch week, most upvoted first; ties are broken by name so the order never jumps around
// Counting a week's upvotes reads every vote row of that week, and every launch page, results page and the Hall of Fame asks for its
// week; a full site crawl (the post-deploy audit, search engines) then read millions of rows a day (Dec 26: the free D1 daily
// limit ran out). Once a week's voting has closed its counts are final, so each Worker isolate keeps a closed week for
// CLOSED_WEEK_TTL_MS; a week still open is always read fresh. `fresh` skips the cache (the admin integrity check).
export const CLOSED_WEEK_TTL_MS = 60 * 60_000;
const closedWeeks = new Map();
// Launches hidden from the admin dashboard are left out (they leave the ranking too); `includeHidden` is for the admin pages only.
export async function listWeek(db, week, { fresh = false, now = Date.now(), includeHidden = false } = {}) {
  const rows = await weekRowsFor(db, week, { fresh, now });
  if (includeHidden) return rows;
  const settings = await readSettings(db, { now });
  return settings.hidden.length ? rows.filter(r => !isHidden(settings, r.slug)) : rows;
}
async function weekRowsFor(db, week, { fresh, now }) {
  const hit = !fresh && isD1(db) && closedWeeks.get(week);
  if (hit && now - hit.at >= 0 && now - hit.at < CLOSED_WEEK_TTL_MS) return hit.rows.map(r => ({ ...r }));
  const { results } = await db.prepare(
    `SELECT ${WITH_VOTES} FROM launches l WHERE l.launch_week = ? ORDER BY votes DESC, l.name COLLATE NOCASE ASC`
  ).bind(week).all();
  const rows = results.map(shape);
  if (isD1(db) && rows.length && rows.every(r => now >= launchClosesAt(r.launch_date))) closedWeeks.set(week, { at: now, rows: rows.map(r => ({ ...r })) });
  return rows;
}

// The launch week to show: the latest one that has opened, or else the first upcoming one.
// -> { week, launchDate, opensAt (ms), closesAt (ms), open (has opened), closed (voting is over) } or null when nothing is seeded yet
// The list of weeks reads every launch row (about 350), and almost every launch page, /api/ and /mcp request asks for it, so the
// free plan's daily D1 reads (5 million rows) went mostly to this one question. The list only changes when launches are added
// (a deploy or a seed), so each Worker isolate keeps it for WEEKS_TTL_MS. The site has one D1 database, and a request may be
// handed a fresh binding object, so every real D1 binding shares the one entry; any other database (a test's) only its own.
export const WEEKS_TTL_MS = 5 * 60_000;
let weeksCache = null;
const isD1 = db => !!db && db.constructor && db.constructor.name === 'D1Database';

async function weekRows(db, now) {
  const hit = weeksCache;
  if (hit && (hit.db === db || (isD1(db) && isD1(hit.db))) && now - hit.at >= 0 && now - hit.at < WEEKS_TTL_MS) return hit.rows;
  const { results } = await db.prepare(
    'SELECT launch_week AS week, MIN(launch_date) AS launch_date FROM launches GROUP BY launch_week ORDER BY launch_week'
  ).all();
  // an empty list is not kept, so a database that is still being loaded is asked again next time
  if (results.length) weeksCache = { db, at: now, rows: results };
  return results;
}

export async function currentWeek(db, now) {
  const results = await weekRows(db, now);
  if (!results.length) return null;
  const weeks = results.map(r => ({ week: r.week, launchDate: r.launch_date, opensAt: launchOpensAt(r.launch_date), closesAt: launchClosesAt(r.launch_date), announcesAt: lineupAnnouncedAt(r.launch_date) }));
  const started = weeks.filter(w => now >= w.opensAt);
  const pick = started.length ? started[started.length - 1] : weeks[0];
  // announced: the lineup is public from the Wednesday before launch day (lib/time.js); until then it isn't shown or listed
  return { ...pick, open: now >= pick.opensAt, closed: now >= pick.closesAt, announced: now >= pick.announcesAt };
}

// One launch week by number: { week, launchDate, opensAt, closesAt, open, closed }, or null when no launch has that week
export async function weekInfo(db, n, now) {
  const row = await db.prepare('SELECT launch_week AS week, MIN(launch_date) AS launch_date FROM launches WHERE launch_week = ? GROUP BY launch_week').bind(n).first();
  if (!row) return null;
  const opensAt = launchOpensAt(row.launch_date), closesAt = launchClosesAt(row.launch_date), announcesAt = lineupAnnouncedAt(row.launch_date);
  return { week: row.week, launchDate: row.launch_date, opensAt, closesAt, announcesAt, open: now >= opensAt, closed: now >= closesAt, announced: now >= announcesAt };
}
