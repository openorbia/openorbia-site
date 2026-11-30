// Reading launches from D1.

import { launchOpensAt, launchClosesAt, lineupAnnouncedAt } from './time.js';

const COLUMNS = ['slug', 'name', 'tagline', 'description', 'category', 'repo_url', 'website_url', 'logo_url', 'screenshots', 'video_url',
  'maker_name', 'maker_links', 'maker_story', 'license', 'launch_week', 'launch_date', 'facts'].map(c => `l.${c}`).join(', ');
// Public vote total: visitor upvotes plus the active admin adjustments (vote_adjustments, lib/admin-api.js). The How voting works page
// says totals include votes added by OpenOrbia. Visitor vote rows themselves are never changed.
export const ADDED_VOTES = slugCol => `(SELECT COALESCE(SUM(a.delta), 0) FROM vote_adjustments a WHERE a.launch_slug = ${slugCol} AND a.reverted_at IS NULL)`;
const WITH_VOTES = `${COLUMNS}, ((SELECT COUNT(*) FROM votes v WHERE v.launch_slug = l.slug) + ${ADDED_VOTES('l.slug')}) AS votes`;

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

export async function getLaunch(db, slug) {
  const row = await db.prepare(`SELECT ${WITH_VOTES} FROM launches l WHERE l.slug = ?`).bind(slug).first();
  return row ? shape(row) : null;
}

// One launch week, most upvoted first; ties are broken by name so the order never jumps around
export async function listWeek(db, week) {
  const { results } = await db.prepare(
    `SELECT ${WITH_VOTES} FROM launches l WHERE l.launch_week = ? ORDER BY votes DESC, l.name COLLATE NOCASE ASC`
  ).bind(week).all();
  return results.map(shape);
}

// The launch week to show: the latest one that has opened, or else the first upcoming one.
// -> { week, launchDate, opensAt (ms), closesAt (ms), open (has opened), closed (voting is over) } or null when nothing is seeded yet
export async function currentWeek(db, now) {
  const { results } = await db.prepare(
    'SELECT launch_week AS week, MIN(launch_date) AS launch_date FROM launches GROUP BY launch_week ORDER BY launch_week'
  ).all();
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
