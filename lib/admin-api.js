// The admin API under /api/admin/ (functions/api/admin/[[path]].js), used by the dashboard at /admin/.
//
// Every request is authorized first (lib/admin-auth.js): Cloudflare Access sign-in, checked here on the server, plus the ADMIN_EMAILS
// allowlist. Nothing below runs for anyone else.
//
// What this API never does: insert, change or delete a visitor vote, or change how public voting works. The public pages keep counting
// the votes table only (lib/launches.js). Admin adjustments live in their own table (vote_adjustments), each with a required reason, the
// admin's email and a time, and every change is written to admin_audit_log in the same transaction. An adjustment is undone by marking
// it reverted, never by deleting it.
//
// Notes left with "Did this work for you?" (lib/feedback.js) are listed at #feedback; an admin approves a note before it shows on its tool
// page, or hides it. Each change is written to admin_audit_log in the same transaction.
//
// All SQL is parameterized. Every input is checked before it reaches a query.

import { missList } from './search-misses.js';
import { shareList } from './share-tracking.js';
import { authorizeAdmin } from './admin-auth.js';
import { rankByCategory } from './results.js';
import { listWeek, currentWeek, weekInfo } from './launches.js';
import { launchOpensAt, launchClosesAt } from './time.js';
import { SLUG_RE, CATEGORIES } from './launch-data.js';
import { rateLimit } from './ratelimit.js';
import { STATUSES, weekSlots, bookedCounts, weekNumber, lineupCounts } from './slots.js';
import data from '../data/launches.json' with { type: 'json' };
import { loadSettings, clearSettingsCache, cleanAnnouncement, SWITCHES, HIDE_REASON_MIN, HIDE_REASON_MAX, ANNOUNCE_LABEL_MAX, ANNOUNCE_TEXT_MAX } from './site-settings.js';
import { draftEntry, fromSubmission, slugFor } from './launch-draft.js';
import { KINDS, recipients, sendUpdate } from './maker-updates.js';

export const ADJUSTMENT_LIMIT = 1000;            // the most one adjustment may add or take away
export const REASON_MIN = 10;
export const REASON_MAX = 500;
export const WRITE_LIMIT = { max: 30, windowSeconds: 600 };   // admin changes per admin per 10 minutes
export const BULK_LIMIT = 100;               // launches in one bulk adjustment
export const DEFAULT_DELTA = 40;             // what the dashboard's adjustment field starts at
const MAX_BODY_CHARS = 16384;

// Thresholds for the "worth a look" checks. None of them is proof of anything; the dashboard says so.
export const SUSPICIOUS = {
  burstPerMinute: 5,         // votes for one launch inside one minute
  concentrationMin: 10,      // launches with at least this many votes ...
  concentrationShare: 0.5,   // ... that got at least this share of them in a single hour
  manyLaunchesMin: 5,        // a voter hash that upvoted at least this many launches ...
  manyLaunchesShare: 0.5,    // ... and at least this share of the week's launches
};

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const reply = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
const fail = (status, code, error, extra) => reply(status, { ok: false, code, error }, extra);

const AUTH_MESSAGES = {
  admin_not_configured: 'The admin area is not set up on this deployment.',
  not_signed_in: 'Sign in through Cloudflare Access first.',
  bad_token: 'Your sign-in could not be verified. Sign in again.',
  not_admin: 'This account is not an OpenOrbia admin.',
};

// Votes were stored as ISO ("2026-11-23T06:01:02.345Z", lib/vote.js) or by the column default ("2026-11-23 06:01:02"): both read as
// "YYYY-MM-DD HH:MM:SS" through this expression, which also compares correctly with datetime(x, 'unixepoch').
const TS = col => `replace(substr(${col}, 1, 19), 'T', ' ')`;
const sqlTime = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const shortHash = h => String(h || '').slice(0, 12);

// ---- input checks ----

// -> null when absent, undefined when present but invalid, else the number
const intIn = (v, min, max) => {
  if (v === null || v === undefined || v === '') return null;
  if (!/^-?\d{1,6}$/.test(String(v))) return undefined;
  const n = Number(v);
  return n >= min && n <= max ? n : undefined;
};
const slugOf = v => (typeof v === 'string' && v.length <= 64 && SLUG_RE.test(v) ? v : undefined);
const categoryOf = v => (v === null || v === undefined || v === '' ? null : Object.hasOwn(CATEGORIES, v) ? v : undefined);
const searchOf = v => {
  if (v === null || v === undefined) return '';
  const s = String(v).trim();
  return s.length <= 80 && !/[\u0000-\u001f\u007f]/.test(s) ? s.toLowerCase() : undefined;
};
export function cleanReason(v) {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\r\n/g, '\n').trim();
  if (s.length < REASON_MIN || s.length > REASON_MAX) return null;
  if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(s)) return null;     // newlines are fine; other control characters are not
  return s;
}
export const cleanDelta = v => (Number.isInteger(v) && v !== 0 && Math.abs(v) <= ADJUSTMENT_LIMIT ? v : null);

// ---- shared reads ----

const windowOf = (date, now) => {
  const opensAt = launchOpensAt(date), closesAt = launchClosesAt(date);
  const status = Number.isNaN(opensAt) ? 'unknown' : now < opensAt ? 'upcoming' : now < closesAt ? 'open' : 'closed';
  return { opensAt: Number.isNaN(opensAt) ? null : new Date(opensAt).toISOString(), closesAt: Number.isNaN(closesAt) ? null : new Date(closesAt).toISOString(), status };
};

// Every launch with its organic votes (the public count), its net active adjustment, both totals and both ranks. Ranks follow the
// public rule (lib/results.js): per launch week and category, ties share a rank.
async function allLaunches(db, now) {
  const { results } = await db.prepare(`SELECT l.slug, l.name, l.tagline, l.category, l.launch_week, l.launch_date, l.maker_name,
      (SELECT COUNT(*) FROM votes v WHERE v.launch_slug = l.slug) AS votes,
      (SELECT COALESCE(SUM(a.delta), 0) FROM vote_adjustments a WHERE a.launch_slug = l.slug AND a.reverted_at IS NULL) AS adjustment,
      (SELECT MAX(${TS('v.created_at')}) FROM votes v WHERE v.launch_slug = l.slug) AS last_vote
    FROM launches l ORDER BY l.launch_week DESC, l.name COLLATE NOCASE`).all();
  const rows = results.map(r => ({ ...r, votes: Number(r.votes), adjustment: Number(r.adjustment), adjusted: Number(r.votes) + Number(r.adjustment), ...windowOf(r.launch_date, now) }));
  const byWeek = new Map();
  for (const r of rows) (byWeek.get(r.launch_week) || byWeek.set(r.launch_week, []).get(r.launch_week)).push(r);
  for (const list of byWeek.values()) {
    for (const { entries } of rankByCategory(list)) for (const e of entries) { e.launch.rank = e.rank; e.launch.tied = e.tied; }
    const adjusted = list.map(r => ({ ...r, votes: r.adjusted, ref: r }));
    for (const { entries } of rankByCategory(adjusted)) for (const e of entries) e.launch.ref.adjusted_rank = e.rank;
  }
  return rows;
}

async function weeksOf(db) {
  const { results } = await db.prepare('SELECT launch_week AS week, MIN(launch_date) AS launch_date, COUNT(*) AS launches FROM launches GROUP BY launch_week ORDER BY launch_week').all();
  return results;
}

async function audit(db, limit) {
  const { results } = await db.prepare('SELECT id, admin_email, action, target, details, created_at FROM admin_audit_log ORDER BY id DESC LIMIT ?').bind(limit).all();
  return results.map(r => { let details = {}; try { details = JSON.parse(r.details); } catch { /* kept as {} */ } return { ...r, details }; });
}

// ---- GET handlers ----

async function overview(db, now) {
  const launches = await allLaunches(db, now);
  const weeks = await weeksOf(db);
  const totalRows = (await db.prepare('SELECT COUNT(*) AS n FROM votes').first()).n;
  const orphans = (await db.prepare('SELECT COUNT(*) AS n FROM votes v WHERE NOT EXISTS (SELECT 1 FROM launches l WHERE l.slug = v.launch_slug)').first()).n;
  const since = h => db.prepare(`SELECT COUNT(*) AS n FROM votes v WHERE ${TS('v.created_at')} >= ?`).bind(sqlTime(now - h * 3600_000)).first();
  const [v24, v7] = [(await since(24)).n, (await since(24 * 7)).n];
  const adj = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(delta), 0) AS net FROM vote_adjustments WHERE reverted_at IS NULL').first();
  const { results: perDay } = await db.prepare(`SELECT substr(${TS('v.created_at')}, 1, 10) AS day, COUNT(*) AS n FROM votes v
    WHERE ${TS('v.created_at')} >= ? GROUP BY day ORDER BY day`).bind(sqlTime(now - 30 * 86400_000)).all();

  // Displayed totals vs stored rows, per launch week. "Displayed" is computed by the same function the public pages call (listWeek).
  const integrity = [];
  for (const w of weeks) {
    const displayed = (await listWeek(db, w.week, { fresh: true, includeHidden: true })).reduce((s, l) => s + l.votes, 0);
    const stored = (await db.prepare('SELECT COUNT(*) AS n FROM votes v JOIN launches l ON l.slug = v.launch_slug WHERE l.launch_week = ?').bind(w.week).first()).n;
    integrity.push({ week: w.week, displayed, stored, match: displayed === stored });
  }

  const week1 = launches.filter(l => l.launch_week === 1).length;
  const active = launches.filter(l => l.status === 'open');
  const top = [...launches].filter(l => l.status !== 'upcoming').sort((a, b) => b.votes - a.votes).slice(0, 5)
    .map(({ slug, name, category, launch_week, votes, adjustment }) => ({ slug, name, category, launch_week, votes, adjustment }));
  return {
    totals: { launches: launches.length, votes: totalRows, week1, active: active.length, votes24h: v24, votes7d: v7, adjustments: adj.n, adjustmentNet: adj.net },
    weeks: weeks.map(w => ({ ...w, ...windowOf(w.launch_date, now) })),
    perDay, integrity, orphans, top, recentActivity: await audit(db, 10),
    generatedAt: new Date(now).toISOString(),
  };
}

async function launchesList(db, now, q) {
  const week = intIn(q.get('week'), 1, 9999), category = categoryOf(q.get('category')), search = searchOf(q.get('q'));
  if (week === undefined) return fail(400, 'bad_week', 'Week must be a number.');
  if (category === undefined) return fail(400, 'bad_category', 'Unknown category.');
  if (search === undefined) return fail(400, 'bad_search', 'Search must be at most 80 characters.');
  const all = await allLaunches(db, now);
  const launches = all.filter(l => (week === null || l.launch_week === week) && (category === null || l.category === category)
    && (!search || l.name.toLowerCase().includes(search) || l.slug.includes(search)));
  return reply(200, { ok: true, launches, weeks: (await weeksOf(db)).map(w => w.week), categories: CATEGORIES });
}

async function launchDetail(db, now, slug) {
  if (!slugOf(slug)) return fail(400, 'bad_slug', 'That launch link is not valid.');
  const launch = (await allLaunches(db, now)).find(l => l.slug === slug);
  if (!launch) return fail(404, 'not_found', 'That launch does not exist.');
  const { results: votes } = await db.prepare(`SELECT v.voter_hash, ${TS('v.created_at')} AS created_at,
      (SELECT COUNT(*) FROM votes o JOIN launches ol ON ol.slug = o.launch_slug WHERE o.voter_hash = v.voter_hash AND ol.launch_week = ?) AS voter_launches
    FROM votes v WHERE v.launch_slug = ? ORDER BY created_at DESC LIMIT 1000`).bind(launch.launch_week, slug).all();
  const { results: adjustments } = await db.prepare('SELECT * FROM vote_adjustments WHERE launch_slug = ? ORDER BY id DESC').bind(slug).all();
  const { results: perHour } = await db.prepare(`SELECT substr(${TS('created_at')}, 1, 13) AS hour, COUNT(*) AS n FROM votes WHERE launch_slug = ? GROUP BY hour ORDER BY hour`).bind(slug).all();
  const { settings } = await loadSettings(db, { now, fresh: true });
  return reply(200, {
    ok: true, launch: { ...launch, hidden: settings.hidden.find(h => h.slug === slug) || null },
    votes: votes.map(v => ({ voter: shortHash(v.voter_hash), created_at: v.created_at, voter_launches: Number(v.voter_launches) })),
    votesShown: votes.length, adjustments, perHour,
  });
}

async function votesList(db, q) {
  const slug = q.get('slug') ? slugOf(q.get('slug')) : null;
  const week = intIn(q.get('week'), 1, 9999);
  const limitIn = intIn(q.get('limit'), 1, 500), offsetIn = intIn(q.get('offset'), 0, 1_000_000);
  const limit = limitIn === null ? 100 : limitIn, offset = offsetIn === null ? 0 : offsetIn;
  if (slug === undefined) return fail(400, 'bad_slug', 'That launch link is not valid.');
  if (week === undefined || limit === undefined || offset === undefined) return fail(400, 'bad_request', 'Check the filters.');
  const where = [], args = [];
  if (slug) { where.push('v.launch_slug = ?'); args.push(slug); }
  if (week !== null) { where.push('l.launch_week = ?'); args.push(week); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = (await db.prepare(`SELECT COUNT(*) AS n FROM votes v LEFT JOIN launches l ON l.slug = v.launch_slug ${w}`).bind(...args).first()).n;
  const { results } = await db.prepare(`SELECT v.launch_slug, l.name, l.launch_week, v.voter_hash, ${TS('v.created_at')} AS created_at
    FROM votes v LEFT JOIN launches l ON l.slug = v.launch_slug ${w} ORDER BY created_at DESC, v.launch_slug LIMIT ? OFFSET ?`).bind(...args, limit, offset).all();
  return reply(200, { ok: true, total, limit, offset, votes: results.map(r => ({ ...r, voter_hash: undefined, voter: shortHash(r.voter_hash) })) });
}

async function suspicious(db, now, q) {
  const weeks = await weeksOf(db);
  let week = intIn(q.get('week'), 1, 9999);
  if (week === undefined) return fail(400, 'bad_week', 'Week must be a number.');
  if (week === null) {
    const started = weeks.filter(w => now >= launchOpensAt(w.launch_date));
    week = (started.at(-1) || weeks[0] || { week: 1 }).week;
  }
  const inWeek = 'v.launch_slug IN (SELECT slug FROM launches WHERE launch_week = ?)';
  const launchCount = (await db.prepare('SELECT COUNT(*) AS n FROM launches WHERE launch_week = ?').bind(week).first()).n;
  const totalVotes = (await db.prepare(`SELECT COUNT(*) AS n FROM votes v WHERE ${inWeek}`).bind(week).first()).n;

  const manyMin = Math.max(SUSPICIOUS.manyLaunchesMin, Math.ceil(launchCount * SUSPICIOUS.manyLaunchesShare));
  const { results: manyLaunches } = await db.prepare(`SELECT v.voter_hash, COUNT(*) AS launches, MIN(${TS('v.created_at')}) AS first_vote,
      MAX(${TS('v.created_at')}) AS last_vote FROM votes v WHERE ${inWeek} GROUP BY v.voter_hash HAVING COUNT(*) >= ? ORDER BY launches DESC LIMIT 50`)
    .bind(week, manyMin).all();

  const { results: bursts } = await db.prepare(`SELECT v.launch_slug, substr(${TS('v.created_at')}, 1, 16) AS minute, COUNT(*) AS n
    FROM votes v WHERE ${inWeek} GROUP BY v.launch_slug, minute HAVING COUNT(*) >= ? ORDER BY n DESC, minute LIMIT 50`)
    .bind(week, SUSPICIOUS.burstPerMinute).all();

  const { results: hourly } = await db.prepare(`SELECT v.launch_slug, substr(${TS('v.created_at')}, 1, 13) AS hour, COUNT(*) AS n
    FROM votes v WHERE ${inWeek} GROUP BY v.launch_slug, hour`).bind(week).all();
  const perLaunch = new Map();
  for (const h of hourly) {
    const p = perLaunch.get(h.launch_slug) || { total: 0, max: 0, hour: null };
    p.total += h.n; if (h.n > p.max) { p.max = h.n; p.hour = h.hour; }
    perLaunch.set(h.launch_slug, p);
  }
  const concentrated = [...perLaunch].filter(([, p]) => p.total >= SUSPICIOUS.concentrationMin && p.max / p.total >= SUSPICIOUS.concentrationShare)
    .map(([launch_slug, p]) => ({ launch_slug, total: p.total, peak_hour: p.hour, peak_votes: p.max, share: Math.round((p.max / p.total) * 100) / 100 }))
    .sort((a, b) => b.share - a.share);

  // Votes stored outside the launch's own voting window (lib/vote.js refuses those, so any here would mean a problem)
  const outside = [];
  const { results: dates } = await db.prepare('SELECT DISTINCT launch_date FROM launches WHERE launch_week = ?').bind(week).all();
  for (const { launch_date } of dates) {
    const o = launchOpensAt(launch_date), c = launchClosesAt(launch_date);
    if (Number.isNaN(o)) continue;
    const { results } = await db.prepare(`SELECT v.launch_slug, COUNT(*) AS n FROM votes v JOIN launches l ON l.slug = v.launch_slug
      WHERE l.launch_week = ? AND l.launch_date = ? AND (${TS('v.created_at')} < ? OR ${TS('v.created_at')} >= ?) GROUP BY v.launch_slug`)
      .bind(week, launch_date, sqlTime(o), sqlTime(c)).all();
    outside.push(...results);
  }

  // The primary key makes a repeated (launch, voter) row impossible; this proves it on the live data
  const duplicates = (await db.prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM votes v WHERE ${inWeek} GROUP BY v.launch_slug, v.voter_hash HAVING COUNT(*) > 1)`).bind(week).first()).n;

  return reply(200, {
    ok: true, week, weeks: weeks.map(w => w.week), launchCount, totalVotes, thresholds: { ...SUSPICIOUS, manyLaunchesUsed: manyMin },
    manyLaunches: manyLaunches.map(r => ({ ...r, voter_hash: undefined, voter: shortHash(r.voter_hash) })),
    bursts, concentrated, outside, duplicates,
  });
}

async function history(db, q) {
  const slug = q.get('slug') ? slugOf(q.get('slug')) : null;
  const week = intIn(q.get('week'), 1, 9999);
  const bucket = q.get('bucket') === 'hour' ? 'hour' : 'day';
  if (slug === undefined || week === undefined) return fail(400, 'bad_request', 'Check the filters.');
  const len = bucket === 'hour' ? 13 : 10;
  const where = [], args = [];
  if (slug) { where.push('v.launch_slug = ?'); args.push(slug); }
  if (week !== null) { where.push('v.launch_slug IN (SELECT slug FROM launches WHERE launch_week = ?)'); args.push(week); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { results } = await db.prepare(`SELECT substr(${TS('v.created_at')}, 1, ${len}) AS t, COUNT(*) AS n FROM votes v ${w} GROUP BY t ORDER BY t`).bind(...args).all();
  let running = 0;
  return reply(200, { ok: true, bucket, series: results.map(r => ({ t: r.t, n: r.n, total: (running += r.n) })) });
}

async function adjustmentsList(db, q) {
  const slug = q.get('slug') ? slugOf(q.get('slug')) : null;
  if (slug === undefined) return fail(400, 'bad_slug', 'That launch link is not valid.');
  const stmt = slug
    ? db.prepare('SELECT a.*, l.name FROM vote_adjustments a LEFT JOIN launches l ON l.slug = a.launch_slug WHERE a.launch_slug = ? ORDER BY a.id DESC LIMIT 500').bind(slug)
    : db.prepare('SELECT a.*, l.name FROM vote_adjustments a LEFT JOIN launches l ON l.slug = a.launch_slug ORDER BY a.id DESC LIMIT 500');
  return reply(200, { ok: true, adjustments: (await stmt.all()).results });
}

// ---- POST handlers (the only writes) ----

// Same-origin JSON only, small bodies, and a budget per admin
async function readWrite(request, env, admin, now) {
  const origin = request.headers.get('Origin');
  const site = request.headers.get('Sec-Fetch-Site');
  if (origin !== new URL(request.url).origin || (site && site !== 'same-origin')) return { error: fail(403, 'forbidden_origin', 'Changes can only be made from the admin page.') };
  if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return { error: fail(415, 'unsupported_media_type', 'Send JSON.') };
  const limited = await rateLimit(env.DB, env.VOTE_SECRET || 'admin-rate', { scope: 'admin-write', ...WRITE_LIMIT }, { ip: admin.email, ua: 'admin' }, now);
  if (limited) return { error: fail(429, 'rate_limited', 'Too many changes. Wait a few minutes.', { 'retry-after': String(limited.wait) }) };
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return { error: fail(400, 'bad_request', 'That request is too large.') };
  let body;
  try { body = JSON.parse(text); } catch { return { error: fail(400, 'bad_request', 'That request could not be read.') }; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: fail(400, 'bad_request', 'That request could not be read.') };
  return { body };
}

const organicOf = async (db, slug) => (await db.prepare('SELECT COUNT(*) AS n FROM votes WHERE launch_slug = ?').bind(slug).first()).n;
const netOf = async (db, slug) => (await db.prepare('SELECT COALESCE(SUM(delta), 0) AS n FROM vote_adjustments WHERE launch_slug = ? AND reverted_at IS NULL').bind(slug).first()).n;

// POST /api/admin/adjustments  { slug } or { slugs: [...] }, plus { delta, reason }. One launch or many (a bulk adjustment) are the same
// operation: every launch is checked first, then all rows and their audit entries are written in one transaction, so a bulk adjustment
// is recorded completely or not at all. Rows written together share a batch_id.
async function createAdjustments(request, env, admin, now) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  const db = env.DB;
  const list = body.slugs !== undefined ? body.slugs : body.slug !== undefined ? [body.slug] : [];
  if (!Array.isArray(list) || !list.length) return fail(400, 'bad_slug', 'Choose at least one launch.');
  if (list.length > BULK_LIMIT) return fail(400, 'too_many', `Choose at most ${BULK_LIMIT} launches at a time.`);
  const slugs = list.map(slugOf);
  if (slugs.some(s => !s)) return fail(400, 'bad_slug', 'One of the launch links is not valid.');
  if (new Set(slugs).size !== slugs.length) return fail(400, 'duplicate_slug', 'A launch was chosen twice.');
  const delta = cleanDelta(body.delta), reason = cleanReason(body.reason);
  if (delta === null) return fail(400, 'bad_delta', `The adjustment must be a whole number from -${ADJUSTMENT_LIMIT} to ${ADJUSTMENT_LIMIT}, not 0.`);
  if (reason === null) return fail(400, 'bad_reason', `Give a reason of ${REASON_MIN} to ${REASON_MAX} characters.`);

  const before = [];
  for (const slug of slugs) {
    const launch = await db.prepare('SELECT slug FROM launches WHERE slug = ?').bind(slug).first();
    if (!launch) return fail(404, 'not_found', `The launch "${slug}" does not exist.`);
    const organic = await organicOf(db, slug), net = await netOf(db, slug);
    if (organic + net + delta < 0) return fail(400, 'below_zero', `The adjusted total of "${slug}" would go below zero.`);
    before.push({ slug, organic, net });
  }

  const at = new Date(now).toISOString();
  const batch = crypto.randomUUID();
  const statements = [];
  for (const { slug, organic, net } of before) {
    statements.push(
      db.prepare('INSERT INTO vote_adjustments (launch_slug, delta, reason, admin_email, created_at, batch_id) VALUES (?, ?, ?, ?, ?, ?)').bind(slug, delta, reason, admin.email, at, batch),
      // same transaction, right after its own insert, so MAX(id) is the row just written
      db.prepare(`INSERT INTO admin_audit_log (admin_email, action, target, details, created_at)
        VALUES (?, 'adjustment.create', ?, json_object('adjustment_id', (SELECT MAX(id) FROM vote_adjustments), 'delta', ?, 'reason', ?, 'organic_votes', ?, 'net_before', ?, 'batch_id', ?, 'batch_size', ?), ?)`)
        .bind(admin.email, slug, delta, reason, organic, net, batch, before.length, at),
    );
  }
  await db.batch(statements);
  const { results } = await db.prepare('SELECT * FROM vote_adjustments WHERE batch_id = ? ORDER BY id').bind(batch).all();
  const totals = new Map(before.map(b => [b.slug, b]));
  return reply(201, {
    ok: true, batch_id: batch,
    adjustments: results.map(r => {
      const b = totals.get(r.launch_slug);
      return { ...r, organic: b.organic, adjustment_net: b.net + delta, adjusted: b.organic + b.net + delta };
    }),
  });
}

// POST /api/admin/adjustments/revert  { id } or { ids: [...] }, plus { reason }. Marks the rows reverted (who, when, why) and logs each
// one; nothing is deleted, so the original adjustment and its audit entry stay. Reverting a whole bulk adjustment sends all its ids.
async function revertAdjustments(request, env, admin, now) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  const db = env.DB;
  const list = body.ids !== undefined ? body.ids : body.id !== undefined ? [body.id] : [];
  if (!Array.isArray(list) || !list.length || list.length > BULK_LIMIT || !list.every(i => Number.isInteger(i) && i > 0)) return fail(400, 'bad_id', 'Choose an adjustment.');
  if (new Set(list).size !== list.length) return fail(400, 'bad_id', 'An adjustment was chosen twice.');
  const reason = cleanReason(body.reason);
  if (reason === null) return fail(400, 'bad_reason', `Give a reason of ${REASON_MIN} to ${REASON_MAX} characters.`);

  const rows = [];
  for (const id of list) {
    const row = await db.prepare('SELECT * FROM vote_adjustments WHERE id = ?').bind(id).first();
    if (!row) return fail(404, 'not_found', `Adjustment ${id} does not exist.`);
    if (row.reverted_at) return fail(409, 'already_reverted', `Adjustment ${id} was already reverted.`);
    rows.push(row);
  }
  const bySlug = new Map();
  for (const r of rows) bySlug.set(r.launch_slug, (bySlug.get(r.launch_slug) || 0) + r.delta);
  for (const [slug, removed] of bySlug) {
    if ((await organicOf(db, slug)) + (await netOf(db, slug)) - removed < 0) return fail(400, 'below_zero', `Reverting would take the adjusted total of "${slug}" below zero.`);
  }

  const at = new Date(now).toISOString();
  const statements = [];
  for (const row of rows) {
    statements.push(
      db.prepare('UPDATE vote_adjustments SET reverted_at = ?, reverted_by = ?, revert_reason = ? WHERE id = ? AND reverted_at IS NULL').bind(at, admin.email, reason, row.id),
      // logged only when this request is the one that reverted it
      db.prepare(`INSERT INTO admin_audit_log (admin_email, action, target, details, created_at)
        SELECT ?, 'adjustment.revert', ?, json_object('adjustment_id', ?, 'delta', ?, 'reason', ?, 'batch_id', ?), ?
        WHERE EXISTS (SELECT 1 FROM vote_adjustments WHERE id = ? AND reverted_at = ? AND reverted_by = ?)`)
        .bind(admin.email, row.launch_slug, row.id, row.delta, reason, row.batch_id, at, row.id, at, admin.email),
    );
  }
  const results = await db.batch(statements);
  const reverted = results.filter((_, i) => i % 2 === 0).reduce((n, r) => n + r.meta.changes, 0);
  if (reverted === 0) return fail(409, 'already_reverted', 'Those adjustments were already reverted.');
  const marks = list.map(() => '?').join(', ');
  const { results: after } = await db.prepare(`SELECT * FROM vote_adjustments WHERE id IN (${marks}) ORDER BY id`).bind(...list).all();
  return reply(200, { ok: true, reverted, adjustments: after });
}

// ---- "Did this work for you?" notes (lib/feedback.js) ----

const FEEDBACK_STATUSES = ['new', 'approved', 'hidden'];
const NO_TABLE = /no such table/i;

// GET /api/admin/feedback?status=new|approved|hidden  -> the notes with that status (newest first), and the answers per tool
async function feedbackList(db, q) {
  const status = FEEDBACK_STATUSES.includes(q.get('status')) ? q.get('status') : 'new';
  try {
    const { results: notes } = await db.prepare(`SELECT rowid AS id, slug, outcome, note, status, ${TS('updated_at')} AS updated_at FROM tool_feedback
      WHERE note <> '' AND status = ? ORDER BY updated_at DESC LIMIT 500`).bind(status).all();
    const { results: tools } = await db.prepare(`SELECT slug, SUM(outcome = 'worked') AS worked, SUM(outcome = 'stuck') AS stuck,
      SUM(note <> '' AND status = 'new') AS waiting FROM tool_feedback GROUP BY slug ORDER BY worked + stuck DESC LIMIT 500`).all();
    return reply(200, { ok: true, status, notes, tools: tools.map(t => ({ slug: t.slug, worked: Number(t.worked) || 0, stuck: Number(t.stuck) || 0, waiting: Number(t.waiting) || 0 })) });
  } catch (e) {
    if (NO_TABLE.test(String(e && e.message))) return reply(200, { ok: true, status, notes: [], tools: [], missing: true });
    throw e;
  }
}

// POST /api/admin/feedback/status  { id, status: 'approved' | 'hidden' | 'new' }
async function setFeedbackStatus(request, env, admin, now) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  const id = body.id;
  if (!Number.isInteger(id) || id < 1) return fail(400, 'invalid', 'Give the note\'s id.');
  if (!FEEDBACK_STATUSES.includes(body.status)) return fail(400, 'invalid', 'Status must be new, approved or hidden.');
  const db = env.DB;
  const row = await db.prepare('SELECT rowid AS id, slug, status FROM tool_feedback WHERE rowid = ?').bind(id).first();
  if (!row) return fail(404, 'not_found', 'No such note.');
  if (row.status === body.status) return reply(200, { ok: true, id, status: body.status });
  const at = new Date(now).toISOString();
  await db.batch([
    db.prepare('UPDATE tool_feedback SET status = ? WHERE rowid = ?').bind(body.status, id),
    db.prepare(`INSERT INTO admin_audit_log (admin_email, action, target, details, created_at) VALUES (?, 'feedback.status', ?, json_object('id', ?, 'from', ?, 'to', ?), ?)`)
      .bind(admin.email, row.slug, id, row.status, body.status, at),
  ]);
  return reply(200, { ok: true, id, status: body.status });
}

// ---- submissions and launch slots (lib/slots.js) ----
// The queue: badge first (the founder's rule, 2026-12-25), then oldest first. The maker's email is shown here so the founder can write by hand.
const SUBMISSION_STATUSES = Object.keys(STATUSES);
const NOTE_MAX = 500;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MISSING_COL = /no such column|no such table/i;

async function submissionsList(db, now, q) {
  const status = q.get('status');
  const where = SUBMISSION_STATUSES.includes(status) ? 'WHERE status = ?' : "WHERE status IN ('new', 'checking', 'needs_changes', 'confirmed')";
  const binds = SUBMISSION_STATUSES.includes(status) ? [status] : [];
  const weeks = weekSlots({ now, booked: await bookedCounts(db) });
  try {
    const { results } = await db.prepare(`SELECT id, tool_name, url, maker_name, email, status, week_date, badge_url, review_note, maker_story, free_kind, card_required, paid_level, ${TS('created_at')} AS created_at
      FROM submissions ${where} ORDER BY (badge_url <> '') DESC, id ASC LIMIT 500`).bind(...binds).all();
    return reply(200, { ok: true, status: status || 'open', statuses: STATUSES, weeks, submissions: results.map(r => ({ ...r, week: r.week_date ? weekNumber(r.week_date) : 0 })) });
  } catch (e) {
    if (MISSING_COL.test(String(e && e.message))) return reply(200, { ok: true, status: status || 'open', statuses: STATUSES, weeks, submissions: [], missing: true });
    throw e;
  }
}

// POST /api/admin/submissions/update  { id, status?, week_date?, note? }. Moving a tool into a week checks that the week has room.
async function updateSubmission(request, env, admin, now) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  const id = body.id;
  if (!Number.isInteger(id) || id < 1) return fail(400, 'invalid', 'Give the submission\'s id.');
  if (body.status !== undefined && !SUBMISSION_STATUSES.includes(body.status)) return fail(400, 'invalid', `Status must be one of: ${SUBMISSION_STATUSES.join(', ')}.`);
  if (body.week_date !== undefined && body.week_date !== '' && !(typeof body.week_date === 'string' && DATE_RE.test(body.week_date))) return fail(400, 'invalid', 'Pick a week from the list.');
  if (body.note !== undefined && (typeof body.note !== 'string' || body.note.length > NOTE_MAX)) return fail(400, 'invalid', `The note must be ${NOTE_MAX} characters or fewer.`);
  const db = env.DB;
  const row = await db.prepare('SELECT id, tool_name, status, week_date, review_note FROM submissions WHERE id = ?').bind(id).first();
  if (!row) return fail(404, 'not_found', 'No such submission.');
  const next = {
    status: body.status ?? row.status,
    week_date: body.week_date ?? row.week_date,
    review_note: body.note !== undefined ? body.note.trim() : row.review_note,
  };
  if (next.week_date && next.week_date !== row.week_date) {
    const slot = weekSlots({ now, booked: await bookedCounts(db) }).find(s => s.date === next.week_date);
    if (!slot) return fail(400, 'invalid', 'That week is not open for booking.');
    if (slot.full) return fail(409, 'week_full', `Week ${slot.week} is full (${slot.taken} taken).`);
  }
  const at = new Date(now).toISOString();
  await db.batch([
    db.prepare('UPDATE submissions SET status = ?, week_date = ?, review_note = ? WHERE id = ?').bind(next.status, next.week_date, next.review_note, id),
    db.prepare(`INSERT INTO admin_audit_log (admin_email, action, target, details, created_at) VALUES (?, 'submission.update', ?, json_object('id', ?, 'from', json_object('status', ?, 'week', ?), 'to', json_object('status', ?, 'week', ?)), ?)`)
      .bind(admin.email, row.tool_name, id, row.status, row.week_date, next.status, next.week_date, at),
  ]);
  return reply(200, { ok: true, id, ...next });
}

// GET /api/admin/claims: makers who claimed their listing (lib/claim.js), newest first, with their note; `missing` before the migration
async function claimsList(db) {
  try {
    const { results } = await db.prepare(`SELECT id, slug, email, note, source_url, status, ${TS('created_at')} AS created_at FROM claims ORDER BY id DESC LIMIT 500`).all();
    return reply(200, { ok: true, claims: results });
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return reply(200, { ok: true, claims: [], missing: true });
    throw e;
  }
}

// POST /api/admin/claims/update  { id, status: 'verified' | 'revoked' }: revoke a claim (or restore it); the tool page follows
async function updateClaim(request, env, admin, now) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  if (!Number.isInteger(body.id) || body.id < 1) return fail(400, 'invalid', 'Give the claim\'s id.');
  if (!['verified', 'revoked'].includes(body.status)) return fail(400, 'invalid', 'Status must be verified or revoked.');
  const db = env.DB;
  const row = await db.prepare('SELECT id, slug, status FROM claims WHERE id = ?').bind(body.id).first();
  if (!row) return fail(404, 'not_found', 'No such claim.');
  await db.batch([
    db.prepare('UPDATE claims SET status = ? WHERE id = ?').bind(body.status, body.id),
    db.prepare(`INSERT INTO admin_audit_log (admin_email, action, target, details, created_at) VALUES (?, 'claim.update', ?, json_object('id', ?, 'from', ?, 'to', ?), ?)`)
      .bind(admin.email, row.slug, body.id, row.status, body.status, new Date(now).toISOString()),
  ]);
  return reply(200, { ok: true, id: body.id, status: body.status });
}

// GET /api/admin/help: questions from the "Need help?" bubble (lib/help-bubble.js), unanswered first; `missing` before the migration
async function helpList(db) {
  try {
    const { results } = await db.prepare(`SELECT id, page, email, message, status, ${TS('created_at')} AS created_at FROM help_messages ORDER BY status = 'answered', id DESC LIMIT 500`).all();
    return reply(200, { ok: true, messages: results });
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return reply(200, { ok: true, messages: [], missing: true });
    throw e;
  }
}

// POST /api/admin/help/update  { id, status: 'new' | 'answered' }
async function updateHelp(request, env, admin, now) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  if (!Number.isInteger(body.id) || body.id < 1) return fail(400, 'invalid', 'Give the message\'s id.');
  if (!['new', 'answered'].includes(body.status)) return fail(400, 'invalid', 'Status must be new or answered.');
  const db = env.DB;
  const row = await db.prepare('SELECT id, status FROM help_messages WHERE id = ?').bind(body.id).first();
  if (!row) return fail(404, 'not_found', 'No such message.');
  await db.batch([
    db.prepare('UPDATE help_messages SET status = ? WHERE id = ?').bind(body.status, body.id),
    db.prepare(`INSERT INTO admin_audit_log (admin_email, action, target, details, created_at) VALUES (?, 'help.update', ?, json_object('from', ?, 'to', ?), ?)`)
      .bind(admin.email, String(body.id), row.status, body.status, new Date(now).toISOString()),
  ]);
  return reply(200, { ok: true, id: body.id, status: body.status });
}


// ---- Launch Week board (#week) ----

// GET /api/admin/week: the week on the launch clock now (open, or the next to open), every launch in it with its public rank and
// whether it is hidden, and the next weeks' slots with the submissions booked into each. Read only.
async function weekBoard(db, now) {
  const [all, { settings }, booked] = await Promise.all([allLaunches(db, now), loadSettings(db, { now, fresh: true }), bookedCounts(db)]);
  const cur = await currentWeek(db, now);
  const hidden = new Set(settings.hidden.map(h => h.slug));
  const pack = l => ({ slug: l.slug, name: l.name, category: l.category, votes: l.votes, adjustment: l.adjustment, rank: l.rank, tied: l.tied, hidden: hidden.has(l.slug) });
  const current = cur ? {
    week: cur.week, launch_date: cur.launchDate, opens_at: cur.opensAt, closes_at: cur.closesAt, open: cur.open, closed: cur.closed,
    launches: all.filter(l => l.launch_week === cur.week).map(pack),
  } : null;
  let subs = [];
  try {
    const { results } = await db.prepare(`SELECT id, tool_name, url, maker_name, status, week_date, badge_url FROM submissions
      WHERE week_date <> '' AND status IN ('new', 'checking', 'needs_changes', 'confirmed') ORDER BY week_date, id LIMIT 1000`).all();
    subs = results;
  } catch { /* no week_date column yet */ }
  const lineup = lineupCounts();
  const weeks = weekSlots({ now, booked }).map(w => ({ ...w, scheduled: lineup[w.date] || 0, submissions: subs.filter(r => r.week_date === w.date) }));
  return reply(200, { ok: true, now, current, weeks, statuses: STATUSES, hidden: settings.hidden });
}

// GET /api/admin/submissions/<id>/draft: a data/launches.json entry drafted from the submission (lib/launch-draft.js), with what is
// still missing. Never the maker's email. A launch goes live only once the entry, with facts checked against the docs, is merged.
async function submissionDraft(db, id) {
  if (!/^\d{1,9}$/.test(id)) return fail(400, 'invalid', 'Give the submission\'s id.');
  const row = await db.prepare('SELECT * FROM submissions WHERE id = ?').bind(Number(id)).first();
  if (!row) return fail(404, 'not_found', 'No such submission.');
  const week = row.week_date ? weekNumber(row.week_date) : undefined;
  const { entry, todo } = draftEntry(fromSubmission(row), { slug: slugFor(row.tool_name), ...(week ? { week } : {}) });
  return reply(200, { ok: true, id: row.id, entry, todo });
}

// ---- Site switches (#site, lib/site-settings.js) ----

async function siteSettings(db, now) {
  const { settings, meta, missing } = await loadSettings(db, { now, fresh: true });
  return reply(200, { ok: true, settings, meta, missing, switches: SWITCHES, limits: { label: ANNOUNCE_LABEL_MAX, text: ANNOUNCE_TEXT_MAX, reason: [HIDE_REASON_MIN, HIDE_REASON_MAX] } });
}

// One key's new value and its audit entry, in one transaction. Fails plainly before the migration.
async function saveSetting(db, admin, now, key, value, action, target, details) {
  const at = new Date(now).toISOString();
  try {
    await db.batch([
      db.prepare(`INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`).bind(key, JSON.stringify(value), admin.email, at),
      db.prepare('INSERT INTO admin_audit_log (admin_email, action, target, details, created_at) VALUES (?, ?, ?, ?, ?)').bind(admin.email, action, target, JSON.stringify(details), at),
    ]);
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return fail(503, 'not_migrated', 'The site_settings table is not in the database yet. Run Actions -> Database upgrade (apply).');
    throw e;
  }
  clearSettingsCache();
  return null;
}

// POST /api/admin/site/announcement  { on, label, text, link }
async function setAnnouncement(request, env, admin, now) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  const { value, problem } = cleanAnnouncement(body);
  if (problem) return fail(400, 'invalid', problem);
  const { settings } = await loadSettings(env.DB, { now, fresh: true });
  const failed = await saveSetting(env.DB, admin, now, 'announcement', value, 'site.announcement', value.on ? 'on' : 'off', { from: settings.announcement, to: value });
  return failed || reply(200, { ok: true, announcement: value });
}

// POST /api/admin/site/switch  { key, on }
async function setSwitch(request, env, admin, now) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  if (!Object.hasOwn(SWITCHES, body.key)) return fail(400, 'invalid', `Switch must be one of: ${Object.keys(SWITCHES).join(', ')}.`);
  if (typeof body.on !== 'boolean') return fail(400, 'invalid', 'Say on (true) or off (false).');
  const { settings } = await loadSettings(env.DB, { now, fresh: true });
  const switches = { ...settings.switches, [body.key]: body.on };
  const failed = await saveSetting(env.DB, admin, now, 'switches', switches, 'site.switch', body.key, { from: settings.switches[body.key], to: body.on });
  return failed || reply(200, { ok: true, switches });
}

const reasonOf = v => {
  const r = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return r.length >= HIDE_REASON_MIN && r.length <= HIDE_REASON_MAX ? r : null;
};

// POST /api/admin/site/hide  { slug, reason }: takes a launch off the site at once (its page, lists, ranking, votes, feeds, sitemap)
// POST /api/admin/site/unhide  { slug, reason }: puts it back. Votes are never touched either way.
async function setHidden(request, env, admin, now, hide) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  const slug = slugOf(body.slug);
  if (!slug) return fail(400, 'bad_slug', 'That launch link is not valid.');
  const reason = reasonOf(body.reason);
  if (!reason) return fail(400, 'invalid', `Give a reason (${HIDE_REASON_MIN} to ${HIDE_REASON_MAX} characters).`);
  const launch = await env.DB.prepare('SELECT slug, name FROM launches WHERE slug = ?').bind(slug).first();
  if (!launch) return fail(404, 'not_found', 'That launch does not exist.');
  const { settings } = await loadSettings(env.DB, { now, fresh: true });
  const was = settings.hidden.some(h => h.slug === slug);
  if (hide === was) return fail(409, 'unchanged', hide ? `${launch.name} is already hidden.` : `${launch.name} is not hidden.`);
  const hidden = hide ? [...settings.hidden, { slug, reason, by: admin.email, at: new Date(now).toISOString() }] : settings.hidden.filter(h => h.slug !== slug);
  const failed = await saveSetting(env.DB, admin, now, 'hidden', hidden, hide ? 'launch.hide' : 'launch.unhide', slug, { name: launch.name, reason });
  return failed || reply(200, { ok: true, slug, hidden: hide });
}

// ---- Today (#today): what needs the founder now, in one list ----

const REPO_API = 'https://api.github.com/repos/openorbia/openorbia-site';
export const GITHUB_TTL_S = 600;

// Open issues and the last production deploy, from GitHub's public API (no token: the repository is public). Kept 10 minutes in the
// edge cache, because the unauthenticated limit is small; null when GitHub can't be reached, and the page says so.
async function githubState(fetchImpl, cache) {
  const key = new Request('https://cache.openorbia.internal/admin-github');
  if (cache) { const hit = await cache.match(key); if (hit) return hit.json(); }
  const get = async path => {
    const res = await fetchImpl(path.startsWith('https://') ? path : `${REPO_API}${path}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'openorbia-admin' } });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  };
  try {
    const [issues, runs] = await Promise.all([get('/issues?state=open&per_page=50'), get('/actions/workflows/deploy.yml/runs?branch=main&per_page=1')]);
    const run = (runs.workflow_runs || [])[0];
    // The weekly "Who links to OpenOrbia" check (.github/workflows/backlink-check.yml) files its count as an issue title; the newest
    // one, open or closed, is the latest count. Its own try: the search API can be rate-limited without losing the rest.
    let backlinks = null;
    try {
      const q = encodeURIComponent('repo:openorbia/openorbia-site is:issue in:title "Who links to OpenOrbia"');
      const hit = ((await get(`https://api.github.com/search/issues?q=${q}&sort=created&order=desc&per_page=1`)).items || [])[0];
      const m = hit && /:\s*(\d+) of (\d+)/.exec(String(hit.title));
      if (m) backlinks = { linking: Number(m[1]), checked: Number(m[2]), url: hit.html_url, at: hit.updated_at };
    } catch { /* leave it out */ }
    const value = {
      issues: issues.filter(i => !i.pull_request).map(i => ({ number: i.number, title: String(i.title).slice(0, 200), url: i.html_url, created_at: i.created_at })),
      pulls: issues.filter(i => i.pull_request).map(i => ({ number: i.number, title: String(i.title).slice(0, 200), url: i.html_url, created_at: i.created_at })),
      deploy: run ? { status: run.status, conclusion: run.conclusion, url: run.html_url, at: run.updated_at, title: String(run.display_title || '').slice(0, 200) } : null,
      backlinks,
    };
    if (cache) await cache.put(key, new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${GITHUB_TTL_S}` } }));
    return value;
  } catch { return null; }
}

// The next few Launch Weeks a maker can book that are almost full, so the founder sees it before promising a spot by email
// (lib/slots.js counts the lineup and the submissions that hold a spot). -> [{ week, label, left }]
export const SOON_WEEKS = 4, FEW_LEFT = 5;
export const nearlyFullWeeks = slots => slots.slice(0, SOON_WEEKS).filter(w => w.left > 0 && w.left <= FEW_LEFT).map(({ week, label, left }) => ({ week, label, left }));

// Launches whose live badge was shown on a website (not a GitHub README) in the last 30 days, from the share counts
// (lib/share-tracking.js): any page of the maker's site counts, where the weekly backlink check reads only the home page.
// null until the share_counts table exists.
export const BADGE_DAYS = 30;
async function badgeSites(db, now) {
  try {
    const since = new Date(now - (BADGE_DAYS + 1) * 864e5).toISOString().slice(0, 10);
    const r = await db.prepare("SELECT COUNT(DISTINCT slug) AS n FROM share_counts WHERE kind = 'badge' AND source <> 'github' AND day >= ?").bind(since).first();
    return Number(r && r.n) || 0;
  } catch { return null; }
}

// Before a lineup is announced: confirmed submissions for one of the next weeks, compared with data/launches.json by their
// website or repository. `missing`: confirmed but not in the lineup file yet, so they'd be left out of the announcement.
// `twice`: already in the lineup file but still "confirmed", so the week counts them twice (mark them Live).
// A GitHub address is compared by owner/repo, any other by hostname without "www.".
export const siteKey = url => {
  try {
    const u = new URL(String(url)); const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'github.com') { const [owner, repo] = u.pathname.split('/').filter(Boolean); return owner && repo ? `github.com/${owner}/${repo}`.toLowerCase().replace(/\.git$/, '') : ''; }
    return host;
  } catch { return ''; }
};
export const LINEUP_AHEAD_DAYS = 21;
export function lineupGaps(subs, launches, now) {
  const today = new Date(now).toISOString().slice(0, 10), until = new Date(now + LINEUP_AHEAD_DAYS * 864e5).toISOString().slice(0, 10);
  const keys = new Set(launches.flatMap(l => [siteKey(l.website_url), siteKey(l.repo_url)]).filter(Boolean));
  const missing = [], twice = [];
  for (const r of subs) {
    if (r.status !== 'confirmed' || !r.week_date || r.week_date < today || r.week_date > until) continue;
    (keys.has(siteKey(r.url)) ? twice : missing).push({ id: r.id, tool: r.tool_name, week: weekNumber(r.week_date) });
  }
  return { missing, twice };
}
async function confirmedSoon(db) {
  try { return (await db.prepare("SELECT id, tool_name, url, status, week_date FROM submissions WHERE status = 'confirmed' AND week_date <> ''").all()).results || []; }
  catch { return []; }
}

// Submissions through the form: how many came in over the last 7 and 30 days, the daily average of each, and how many of
// the last 7 days' picked a Launch Week (the rest chose "any week with room", an option the form no longer offers).
// created_at is stored in UTC as "YYYY-MM-DD HH:MM:SS". null until the submissions table exists.
export async function submissionPace(db, now) {
  try {
    const since = days => new Date(now - days * 864e5).toISOString().slice(0, 19).replace('T', ' ');
    const r = await db.prepare(`SELECT
        SUM(CASE WHEN created_at >= ?1 THEN 1 ELSE 0 END) AS d7,
        SUM(CASE WHEN created_at >= ?1 AND week_date <> '' THEN 1 ELSE 0 END) AS picked7,
        COUNT(*) AS d30
      FROM submissions WHERE created_at >= ?2`).bind(since(7), since(30)).first();
    const d7 = Number(r && r.d7) || 0, d30 = Number(r && r.d30) || 0, picked7 = Number(r && r.picked7) || 0;
    const avg = (n, d) => Math.round(n / d * 10) / 10;
    return { d7, d30, picked7, per_day_7: avg(d7, 7), per_day_30: avg(d30, 30) };
  } catch { return null; }
}

const countOf = async (db, sql) => { try { return Number((await db.prepare(sql).first()).n) || 0; } catch { return null; } };

// GET /api/admin/today
async function today(db, now, { fetchImpl = fetch, cache = globalThis.caches?.default } = {}) {
  const [subsNew, subsChanges, help, feedback, cur, gh, settings, booked, badges, confirmed, pace, alertsActive, alertsPending] = await Promise.all([
    countOf(db, "SELECT COUNT(*) AS n FROM submissions WHERE status = 'new'"),
    countOf(db, "SELECT COUNT(*) AS n FROM submissions WHERE status = 'needs_changes'"),
    countOf(db, "SELECT COUNT(*) AS n FROM help_messages WHERE status = 'new'"),
    countOf(db, "SELECT COUNT(*) AS n FROM tool_feedback WHERE status = 'new' AND note <> ''"),
    currentWeek(db, now),
    githubState(fetchImpl, cache),
    loadSettings(db, { now, fresh: true }),
    bookedCounts(db),
    badgeSites(db, now),
    confirmedSoon(db),
    submissionPace(db, now),
    // price-change alerts (lib/tool-alerts.js): counts only, never an address; null before the Database upgrade adds the table
    countOf(db, "SELECT COUNT(*) AS n FROM tool_alerts WHERE status = 'active'"),
    countOf(db, "SELECT COUNT(*) AS n FROM tool_alerts WHERE status = 'pending'"),
  ]);
  const todo = [];
  const add = (n, label, href, level = 'warn') => { if (n) todo.push({ n, label, href, level }); };
  add(subsNew, 'new tool submissions to review', '#submissions');
  add(subsChanges, 'submissions waiting on the maker (needs changes)', '#submissions', 'info');
  add(help, 'unanswered "Need help?" messages', '#help');
  add(feedback, 'feedback notes to approve or hide', '#feedback');
  const gaps = lineupGaps(confirmed, data.launches, now);
  for (const g of gaps.missing) todo.push({ n: 1, label: `${g.tool} is confirmed for Launch Week ${g.week} but not in the lineup file yet: add it before the lineup is announced`, href: '#submissions', level: 'warn' });
  for (const g of gaps.twice) todo.push({ n: 1, label: `${g.tool} is in the Launch Week ${g.week} lineup but still marked Confirmed, so its week counts it twice: mark it Live`, href: '#submissions', level: 'info' });
  for (const w of nearlyFullWeeks(weekSlots({ now, booked }))) {
    todo.push({ n: w.left, label: `${w.left === 1 ? 'spot' : 'spots'} left in Launch Week ${w.week} (${w.label}): check before offering it to a maker`, href: '#week', level: 'info' });
  }
  if (gh) {
    for (const i of gh.issues) todo.push({ n: 1, label: `GitHub issue #${i.number}: ${i.title}`, href: i.url, level: 'bad', external: true });
    for (const p of gh.pulls) todo.push({ n: 1, label: `Pull request #${p.number} waiting for you: ${p.title}`, href: p.url, level: 'info', external: true });
    if (gh.deploy && gh.deploy.status === 'completed' && gh.deploy.conclusion !== 'success') todo.push({ n: 1, label: `The last deploy did not succeed (${gh.deploy.conclusion})`, href: gh.deploy.url, level: 'bad', external: true });
  }
  const s = settings.settings;
  const paused = Object.entries(s.switches).filter(([, on]) => !on).map(([k]) => k);
  if (paused.length) todo.push({ n: paused.length, label: `paused on the site: ${paused.join(', ')}`, href: '#site', level: 'bad' });
  if (s.hidden.length) todo.push({ n: s.hidden.length, label: 'launches hidden from the site', href: '#site', level: 'info' });
  return reply(200, {
    ok: true, now, todo,
    week: cur ? { week: cur.week, open: cur.open, closed: cur.closed, opens_at: cur.opensAt, closes_at: cur.closesAt } : null,
    deploy: gh ? gh.deploy : null, github: !!gh, backlinks: gh ? gh.backlinks || null : null, badge_sites: badges, submissions: pace, alerts: alertsActive == null ? null : { active: alertsActive, pending: alertsPending },
    announcement: s.announcement.on ? s.announcement.text : '',
  });
}

// ---- Launch emails to makers who asked (lib/maker-updates.js) ----

const UPDATE_LIMIT = 60;   // emails per press of Send
async function updatesTargets(db, now, kind) {
  const now0 = await currentWeek(db, now);
  if (!now0) return { error: fail(409, 'no_week', 'There is no Launch Week yet.') };
  // live: the week open now; results: the last week whose voting has closed (on Monday that is the week before the new one)
  const cur = kind === 'live' || now0.closed ? now0 : await weekInfo(db, now0.week - 1, now);
  if (kind === 'live' && (!cur.open || cur.closed)) return { error: fail(409, 'not_open', `No Launch Week is open right now.`) };
  if (kind === 'results' && (!cur || !cur.closed)) return { error: fail(409, 'not_closed', 'No Launch Week has closed yet.') };
  const launches = (await allLaunches(db, now)).filter(l => l.launch_week === cur.week);
  try { return { cur, ...(await recipients(db, kind, cur.launchDate, launches)) }; }
  catch (e) {
    if (MISSING_COL.test(String(e && e.message))) return { error: fail(503, 'not_migrated', 'The launch-email columns are not in the database yet. Run Actions -> Database upgrade (apply).') };
    throw e;
  }
}

// GET /api/admin/updates?kind=live|results: who would get it (tool names only)
async function updatesPreview(db, now, q) {
  const kind = q.get('kind');
  if (!KINDS.includes(kind)) return fail(400, 'invalid', 'kind must be live or results.');
  const t = await updatesTargets(db, now, kind);
  if (t.error) return t.error;
  return reply(200, { ok: true, kind, week: t.cur.week, tools: t.ready.map(r => r.launch.name), unmatched: t.unmatched });
}

// POST /api/admin/updates/send  { kind }: sends each email once; logged with the count (never the addresses)
async function updatesSend(request, env, admin, now, fetchImpl = fetch) {
  const { body, error } = await readWrite(request, env, admin, now);
  if (error) return error;
  if (!KINDS.includes(body.kind)) return fail(400, 'invalid', 'kind must be live or results.');
  if (!env.BREVO_API_KEY) return fail(503, 'not_configured', 'Email is not set up on this deployment.');
  const t = await updatesTargets(env.DB, now, body.kind);
  if (t.error) return t.error;
  let sent = 0, failed = 0;
  for (const item of t.ready.slice(0, UPDATE_LIMIT)) (await sendUpdate(env.DB, env.BREVO_API_KEY, body.kind, item, fetchImpl)) ? sent++ : failed++;
  await env.DB.prepare('INSERT INTO admin_audit_log (admin_email, action, target, details, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(admin.email, 'updates.send', `week ${t.cur.week}`, JSON.stringify({ kind: body.kind, sent, failed }), new Date(now).toISOString()).run();
  return reply(200, { ok: true, kind: body.kind, sent, failed, left: Math.max(0, t.ready.length - UPDATE_LIMIT) });
}

// ---- router ----

export async function handleAdmin({ request, env, now = Date.now(), fetcher }) {
  const auth = await authorizeAdmin(request, env, { now, ...(fetcher ? { fetcher } : {}) });
  if (!auth.ok) return fail(auth.status, auth.code, AUTH_MESSAGES[auth.code] || 'Not allowed.');
  if (!env.DB) return fail(503, 'not_configured', 'The database is not available.');

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/admin\/?/, '').replace(/\/+$/, '');
  const parts = path ? path.split('/') : [];
  const method = request.method;

  try {
    if (method === 'GET' || method === 'HEAD') {
      const q = url.searchParams;
      if (path === 'me') return reply(200, { ok: true, email: auth.email, dev: !!auth.dev });
      if (path === 'overview') return reply(200, { ok: true, ...(await overview(env.DB, now)) });
      if (path === 'launches') return await launchesList(env.DB, now, q);
      if (parts[0] === 'launches' && parts.length === 2) return await launchDetail(env.DB, now, parts[1]);
      if (path === 'votes') return await votesList(env.DB, q);
      if (path === 'suspicious') return await suspicious(env.DB, now, q);
      if (path === 'history') return await history(env.DB, q);
      if (path === 'adjustments') return await adjustmentsList(env.DB, q);
      if (path === 'feedback') return await feedbackList(env.DB, q);
      if (path === 'searches') return reply(200, { ok: true, ...(await missList(env.DB, now)) });
      if (path === 'shares') return reply(200, { ok: true, ...(await shareList(env.DB, now)) });
      if (path === 'submissions') return await submissionsList(env.DB, now, q);
      if (path === 'claims') return await claimsList(env.DB);
      if (path === 'help') return await helpList(env.DB);
      if (path === 'updates') return await updatesPreview(env.DB, now, q);
      if (path === 'today') return await today(env.DB, now, fetcher ? { fetchImpl: fetcher, cache: null } : {});
      if (path === 'week') return await weekBoard(env.DB, now);
      if (path === 'site') return await siteSettings(env.DB, now);
      if (parts[0] === 'submissions' && parts.length === 3 && parts[2] === 'draft') return await submissionDraft(env.DB, parts[1]);
      if (path === 'audit') return reply(200, { ok: true, entries: await audit(env.DB, intIn(q.get('limit'), 1, 500) || 100) });
      return fail(404, 'not_found', 'No such admin endpoint.');
    }
    if (method === 'POST') {
      if (path === 'adjustments') return await createAdjustments(request, env, auth, now);
      if (path === 'adjustments/revert') return await revertAdjustments(request, env, auth, now);
      if (path === 'feedback/status') return await setFeedbackStatus(request, env, auth, now);
      if (path === 'submissions/update') return await updateSubmission(request, env, auth, now);
      if (path === 'claims/update') return await updateClaim(request, env, auth, now);
      if (path === 'help/update') return await updateHelp(request, env, auth, now);
      if (path === 'updates/send') return await updatesSend(request, env, auth, now, fetcher || fetch);
      if (path === 'site/announcement') return await setAnnouncement(request, env, auth, now);
      if (path === 'site/switch') return await setSwitch(request, env, auth, now);
      if (path === 'site/hide') return await setHidden(request, env, auth, now, true);
      if (path === 'site/unhide') return await setHidden(request, env, auth, now, false);
      return fail(404, 'not_found', 'No such admin endpoint.');
    }
    return fail(405, 'method_not_allowed', 'Use GET or POST.', { allow: 'GET, POST' });
  } catch (e) {
    console.error(`admin api: ${e && e.message}`);
    return fail(500, 'server_error', 'Something went wrong.');
  }
}
