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
import { listWeek } from './launches.js';
import { launchOpensAt, launchClosesAt } from './time.js';
import { SLUG_RE, CATEGORIES } from './launch-data.js';
import { rateLimit } from './ratelimit.js';
import { STATUSES, weekSlots, bookedCounts, weekNumber } from './slots.js';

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
    const displayed = (await listWeek(db, w.week, { fresh: true })).reduce((s, l) => s + l.votes, 0);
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
  return reply(200, {
    ok: true, launch,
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
      return fail(404, 'not_found', 'No such admin endpoint.');
    }
    return fail(405, 'method_not_allowed', 'Use GET or POST.', { allow: 'GET, POST' });
  } catch (e) {
    console.error(`admin api: ${e && e.message}`);
    return fail(500, 'server_error', 'Something went wrong.');
  }
}
