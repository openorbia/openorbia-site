// The admin dashboard: server-side authorization (lib/admin-auth.js), the admin API (lib/admin-api.js), the page (lib/admin-page.js)
// and the migration. The tokens are real RS256 JWTs signed with keys made here, checked the same way as Cloudflare Access tokens.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { authorizeAdmin, verifyAccessJwt, resetKeyCache, adminEmails } from '../lib/admin-auth.js';
import { handleAdmin, cleanReason, cleanDelta } from '../lib/admin-api.js';
import { adminPageResponse } from '../lib/admin-page.js';
import { listWeek } from '../lib/launches.js';
import { launchOpensAt } from '../lib/time.js';
import { MIGRATIONS } from '../lib/migrations.js';
import { onRequest as apiEntry } from '../functions/api/admin/[[path]].js';
import { createDb, addLaunch } from './helpers/d1.js';

const TEAM = 'openorbia-test.cloudflareaccess.com';
const AUD = 'aud-tag-0123456789';
const ADMIN = 'founder@example.com';
const BASE_ENV = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: `${ADMIN}, helper@example.com`, VOTE_SECRET: 'test-secret-0123456789abcdef' };
const OPENS = launchOpensAt('2026-11-23');
const NOW = OPENS + 2 * 24 * 3600 * 1000;           // Wednesday of launch week 1
const iso = ms => new Date(ms).toISOString();

// ---- keys and tokens ----

const b64url = buf => Buffer.from(buf).toString('base64url');
const RSA = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const goodKey = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
const otherKey = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', goodKey.publicKey)), kid: 'k1' };
let certFetches = 0;
const fetcher = async url => {
  certFetches++;
  assert.equal(url, `https://${TEAM}/cdn-cgi/access/certs`);
  return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json' } });
};

async function token(claims = {}, { key = goodKey.privateKey, kid = 'k1', alg = 'RS256' } = {}) {
  const header = b64url(JSON.stringify({ alg, kid, typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ aud: [AUD], email: ADMIN, iss: `https://${TEAM}`, iat: Math.floor(NOW / 1000) - 10, exp: Math.floor(NOW / 1000) + 3600, ...claims }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(sig)}`;
}

let db, env;
beforeEach(() => {
  resetKeyCache();
  db = createDb();
  addLaunch(db, { slug: 'alpha-tool', name: 'Alpha Tool', category: 'sec', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'beta-tool', name: 'Beta Tool', category: 'sec', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'gamma-tool', name: 'Gamma Tool', category: 'biz', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'next-tool', name: 'Next Tool', category: 'job', launch_week: 2, launch_date: '2026-11-30' });
  env = { ...BASE_ENV, DB: db };
});

const addVote = (slug, hash, at) => db.prepare('INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES (?, ?, ?)').bind(slug, hash, at).run();
const count = (sql, ...p) => db.rows(sql, ...p)[0].n;

async function call(path, { method = 'GET', body, tok, headers = {}, host = 'https://www.openorbia.com', e = env, now = NOW } = {}) {
  const h = new Headers(headers);
  if (tok !== null) h.set('Cf-Access-Jwt-Assertion', tok ?? await token());
  if (body !== undefined) {
    if (!h.has('content-type')) h.set('content-type', 'application/json');
    if (!h.has('origin')) h.set('origin', host);
  }
  const request = new Request(`${host}/api/admin/${path}`, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const res = await handleAdmin({ request, env: e, now, fetcher });
  return { status: res.status, headers: res.headers, json: await res.json() };
}

// ---- authorization ----

test('a valid Access token for an allowlisted email is let in, and the email is read from the token', async () => {
  const r = await authorizeAdmin(new Request('https://www.openorbia.com/admin/', { headers: { 'Cf-Access-Jwt-Assertion': await token() } }), env, { now: NOW, fetcher });
  assert.deepEqual(r, { ok: true, email: ADMIN });
  assert.deepEqual([...adminEmails({ ADMIN_EMAILS: ' A@x.com ,, bad, b@y.org' })], ['a@x.com', 'b@y.org']);
});

test('every bad token is refused: forged, wrong audience, wrong issuer, expired, not yet valid, unknown key, alg none, garbage', async () => {
  const cases = {
    forged: await token({}, { key: otherKey.privateKey }),
    wrongAud: await token({ aud: ['someone-else'] }),
    wrongIss: await token({ iss: 'https://evil.cloudflareaccess.com' }),
    expired: await token({ exp: Math.floor(NOW / 1000) - 3600 }),
    notYet: await token({ nbf: Math.floor(NOW / 1000) + 3600 }),
    unknownKid: await token({}, { kid: 'nope' }),
    algNone: (await token({}, { alg: 'none' })).split('.').slice(0, 2).join('.') + '.',
    hs256: await token({}, { alg: 'HS256' }),
    garbage: 'not.a.token',
    tamperedEmail: (() => 0)(),
  };
  const t = await token();
  const [hd, , sg] = t.split('.');
  cases.tamperedEmail = `${hd}.${b64url(JSON.stringify({ aud: [AUD], email: 'attacker@example.com', iss: `https://${TEAM}`, exp: Math.floor(NOW / 1000) + 3600 }))}.${sg}`;
  for (const [name, tok] of Object.entries(cases)) {
    assert.equal(await verifyAccessJwt(tok, { team: TEAM, aud: AUD, now: NOW, fetcher }), null, name);
    const { status, json } = await call('me', { tok });
    assert.equal(status, 401, name);
    assert.equal(json.code, 'bad_token', name);
  }
});

test('a valid token for an email not on the allowlist is refused with 403', async () => {
  const { status, json } = await call('me', { tok: await token({ email: 'stranger@example.com' }) });
  assert.equal(status, 403);
  assert.equal(json.code, 'not_admin');
});

test('no token is 401, and missing settings fail closed with 503 (no allowlist, no team, no audience, a team that is not Access)', async () => {
  assert.equal((await call('me', { tok: null })).status, 401);
  for (const drop of [{ ADMIN_EMAILS: '' }, { ACCESS_TEAM_DOMAIN: '' }, { ACCESS_AUD: '' }, { ACCESS_TEAM_DOMAIN: 'evil.example.com' }]) {
    const r = await call('me', { e: { ...env, ...drop } });
    assert.equal(r.status, 503, JSON.stringify(drop));
    assert.equal(r.json.code, 'admin_not_configured');
  }
});

test('the signing keys are cached per isolate and fetched again only for an unknown key id', async () => {
  certFetches = 0;
  await call('me'); await call('me'); await call('me');
  assert.equal(certFetches, 1);
  // an unknown key id refetches, but not more than every 30 seconds
  await call('me', { tok: await token({}, { kid: 'rotated' }) });
  assert.equal(certFetches, 1, 'too soon after the last fetch');
  await call('me', { tok: await token({}, { kid: 'rotated' }), now: NOW + 31_000 });
  assert.equal(certFetches, 2);
  await call('me', { tok: await token({}, { kid: 'rotated-again' }), now: NOW + 32_000 });
  assert.equal(certFetches, 2);
});

test('the local-development sign-in works only on localhost and only for an allowlisted email', async () => {
  const dev = { ...env, ADMIN_DEV_EMAIL: ADMIN };
  assert.equal((await call('me', { tok: null, e: dev, host: 'http://localhost:8788' })).json.email, ADMIN);
  assert.equal((await call('me', { tok: null, e: dev, host: 'http://127.0.0.1:8788' })).status, 200);
  // on any real host it is ignored, so a token is still required
  for (const host of ['https://www.openorbia.com', 'https://pr-9.openorbia.pages.dev', 'https://localhost.evil.com']) {
    assert.equal((await call('me', { tok: null, e: dev, host })).status, 401, host);
  }
  assert.equal((await call('me', { tok: null, e: { ...env, ADMIN_DEV_EMAIL: 'x@y.com' }, host: 'http://localhost:8788' })).status, 403);
});

test('every admin endpoint refuses an unauthorized request, and nothing is written', async () => {
  const gets = ['me', 'overview', 'launches', 'launches/alpha-tool', 'votes', 'suspicious', 'history', 'adjustments', 'audit', 'unknown'];
  for (const p of gets) assert.equal((await call(p, { tok: null })).status, 401, p);
  const posts = [['adjustments', { slug: 'alpha-tool', delta: 5, reason: 'A long enough reason' }], ['adjustments/revert', { id: 1, reason: 'A long enough reason' }]];
  for (const [p, body] of posts) {
    assert.equal((await call(p, { method: 'POST', body, tok: null })).status, 401, p);
    assert.equal((await call(p, { method: 'POST', body, tok: await token({ email: 'stranger@example.com' }) })).status, 403, p);
  }
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM admin_audit_log'), 0);
});

test('the Pages Function entry point goes through the same check', async () => {
  const res = await apiEntry({ request: new Request('https://www.openorbia.com/api/admin/overview'), env });
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

// ---- the page ----

test('/admin/ draws the dashboard only for an admin, without inline scripts, and is never indexed or cached', async () => {
  const denied = await adminPageResponse({ request: new Request('https://www.openorbia.com/admin/'), env, now: NOW, fetcher });
  assert.equal(denied.status, 401);
  assert.ok(!(await denied.text()).includes('admin.js'), 'the denied page loads no dashboard script');
  const res = await adminPageResponse({ request: new Request('https://www.openorbia.com/admin/', { headers: { 'Cf-Access-Jwt-Assertion': await token() } }), env, now: NOW, fetcher });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  assert.match(res.headers.get('x-robots-tag'), /noindex/);
  const html = await res.text();
  assert.ok(html.includes(ADMIN));
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<script src="\/assets\/admin\.js\?v=[0-9a-f]{10}" defer><\/script>/);
  assert.equal([...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/g)].length, 0, 'no inline scripts');
  assert.match(html, /data-default-delta="40"/, 'the adjustment amount starts at 40');
  for (const nav of ['adjust', 'overview', 'launches', 'votes', 'analytics', 'audit']) assert.ok(html.includes(`href="#${nav}"`), nav);
});

test('the dashboard script puts server data on the page as text, never as HTML', () => {
  const js = readFileSync(new URL('../public/assets/admin.js', import.meta.url), 'utf8');
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(js));
  assert.ok(!/\beval\(|new Function/.test(js));
});

// ---- reads ----

test('overview: totals, Week 1 count, active launches, activity, and stored rows equal displayed totals', async () => {
  addVote('alpha-tool', 'h1', iso(NOW - 3600_000));
  addVote('alpha-tool', 'h2', '2026-11-23 10:00:00');    // the column default's format
  addVote('beta-tool', 'h1', iso(NOW - 30 * 3600_000));
  const { status, json } = await call('overview');
  assert.equal(status, 200);
  assert.deepEqual(json.totals, { launches: 4, votes: 3, week1: 3, active: 3, votes24h: 1, votes7d: 3, adjustments: 0, adjustmentNet: 0 });
  assert.deepEqual(json.integrity, [{ week: 1, displayed: 3, stored: 3, match: true }, { week: 2, displayed: 0, stored: 0, match: true }]);
  assert.equal(json.orphans, 0);
  assert.equal(json.perDay.reduce((s, d) => s + d.n, 0), 3);
  assert.equal(json.top[0].slug, 'alpha-tool');
});

test('launches: filter by week and category, search by name, ranks follow the public rule, and bad filters are refused', async () => {
  addVote('alpha-tool', 'h1', iso(NOW)); addVote('alpha-tool', 'h2', iso(NOW)); addVote('beta-tool', 'h1', iso(NOW));
  const all = (await call('launches')).json.launches;
  assert.equal(all.length, 4);
  const alpha = all.find(l => l.slug === 'alpha-tool'), beta = all.find(l => l.slug === 'beta-tool');
  assert.deepEqual([alpha.rank, alpha.votes, alpha.status, beta.rank], [1, 2, 'open', 2]);
  assert.deepEqual((await call('launches?week=2')).json.launches.map(l => l.slug), ['next-tool']);
  assert.deepEqual((await call('launches?category=biz')).json.launches.map(l => l.slug), ['gamma-tool']);
  assert.deepEqual((await call('launches?q=BETA')).json.launches.map(l => l.slug), ['beta-tool']);
  assert.deepEqual((await call(`launches?q=${encodeURIComponent("' OR 1=1 --")}`)).json.launches, [], 'search text is never SQL');
  for (const bad of ['week=abc', 'week=0', 'category=xyz', `q=${'a'.repeat(81)}`]) assert.equal((await call(`launches?${bad}`)).status, 400, bad);
});

test('launch details: vote records with timestamps and short hashes, hourly history, and bad or unknown slugs', async () => {
  addVote('alpha-tool', 'aaaaaaaaaaaaaaaaaaaaaaaa', iso(NOW - 7200_000));
  addVote('beta-tool', 'aaaaaaaaaaaaaaaaaaaaaaaa', iso(NOW - 7000_000));
  addVote('alpha-tool', 'bbbbbbbbbbbbbbbbbbbbbbbb', iso(NOW - 60_000));
  const { json } = await call('launches/alpha-tool');
  assert.equal(json.launch.votes, 2);
  assert.equal(json.votes.length, 2);
  assert.deepEqual(json.votes[1], { voter: 'aaaaaaaaaaaa', created_at: iso(NOW - 7200_000).slice(0, 19).replace('T', ' '), voter_launches: 2 });
  assert.equal(json.perHour.reduce((s, p) => s + p.n, 0), 2);
  assert.equal((await call('launches/Bad_Slug')).status, 400);
  assert.equal((await call('launches/no-such-tool')).status, 404);
});

test('vote records: filters, paging, and the full voter hash is never sent', async () => {
  for (let i = 0; i < 7; i++) addVote(i < 5 ? 'alpha-tool' : 'next-tool', `hash-${i}-0123456789abcdef`, iso(NOW - i * 1000));
  const page = (await call('votes?week=1&limit=2&offset=2')).json;
  assert.equal(page.total, 5);
  assert.equal(page.votes.length, 2);
  assert.ok(page.votes.every(v => v.voter.length === 12 && !('voter_hash' in v)));
  assert.equal((await call('votes?slug=next-tool')).json.total, 2);
  for (const bad of ['limit=0', 'limit=501', 'offset=-1', 'slug=..%2F', 'week=x']) assert.equal((await call(`votes?${bad}`)).status, 400, bad);
});

test('suspicious patterns: minute bursts, one-hour concentration, voters who upvoted most launches, and no duplicates', async () => {
  const minute = '2026-11-24T15:30';
  for (let i = 0; i < 6; i++) addVote('alpha-tool', `burst-${i}`, `${minute}:${String(i * 5).padStart(2, '0')}.000Z`);
  for (let i = 0; i < 6; i++) addVote('alpha-tool', `spread-${i}`, iso(OPENS + (i + 1) * 3 * 3600_000));
  for (const s of ['alpha-tool', 'beta-tool', 'gamma-tool']) addVote(s, 'everything-voter', iso(NOW - 1000));
  const { json } = await call('suspicious?week=1');
  assert.equal(json.week, 1);
  assert.deepEqual(json.bursts, [{ launch_slug: 'alpha-tool', minute: '2026-11-24 15:30', n: 6 }]);
  assert.equal(json.concentrated.length, 0, '6 of 13 in one hour is under half');
  assert.equal(json.duplicates, 0);
  assert.deepEqual(json.outside, []);
  // with 3 launches the threshold is the minimum of 5, so voting for all 3 is not flagged
  assert.equal(json.manyLaunches.length, 0);
  assert.equal(json.thresholds.manyLaunchesUsed, 5);
  // a vote stored before the window opened is reported
  addVote('beta-tool', 'early', iso(OPENS - 1000));
  assert.deepEqual((await call('suspicious?week=1')).json.outside, [{ launch_slug: 'beta-tool', n: 1 }]);
  assert.equal((await call('suspicious?week=abc')).status, 400);
});

test('vote history per day or hour, with a running total', async () => {
  addVote('alpha-tool', 'a', '2026-11-23T08:00:00.000Z'); addVote('alpha-tool', 'b', '2026-11-23T09:00:00.000Z'); addVote('beta-tool', 'c', '2026-11-24 09:00:00');
  assert.deepEqual((await call('history?week=1')).json.series, [{ t: '2026-11-23', n: 2, total: 2 }, { t: '2026-11-24', n: 1, total: 3 }]);
  assert.equal((await call('history?slug=alpha-tool&bucket=hour')).json.series.length, 2);
});

// ---- adjustments ----

const adjust = (body, opts) => call('adjustments', { method: 'POST', body, ...opts });
const revert = (body, opts) => call('adjustments/revert', { method: 'POST', body, ...opts });
const REASON = 'Correcting a counting error found during manual review';
const publicTotals = async () => [...(await listWeek(db, 1)), ...(await listWeek(db, 2))].map(l => [l.slug, l.votes]);
const voteRows = () => db.rows('SELECT * FROM votes ORDER BY launch_slug, voter_hash').map(r => ({ ...r }));

test('an adjustment is stored apart from votes, with reason, admin and time, logged in the audit trail, and public totals do not change', async () => {
  addVote('alpha-tool', 'h1', iso(NOW));
  const before = await publicTotals(), votesBefore = voteRows();
  const { status, json } = await adjust({ slug: 'alpha-tool', delta: 3, reason: `  ${REASON}  ` });
  assert.equal(status, 201);
  assert.equal(json.adjustments.length, 1);
  const [made] = json.adjustments;
  assert.deepEqual([made.organic, made.adjustment_net, made.adjusted], [1, 3, 4]);
  const row = db.rows('SELECT * FROM vote_adjustments')[0];
  assert.deepEqual({ slug: row.launch_slug, delta: row.delta, reason: row.reason, admin: row.admin_email, at: row.created_at, reverted: row.reverted_at, batch: row.batch_id },
    { slug: 'alpha-tool', delta: 3, reason: REASON, admin: ADMIN, at: iso(NOW), reverted: null, batch: json.batch_id });
  assert.match(json.batch_id, /^[0-9a-f-]{36}$/);
  const log = db.rows('SELECT * FROM admin_audit_log')[0];
  assert.deepEqual([log.action, log.admin_email, log.target, log.created_at], ['adjustment.create', ADMIN, 'alpha-tool', iso(NOW)]);
  assert.deepEqual(JSON.parse(log.details), { adjustment_id: row.id, delta: 3, reason: REASON, organic_votes: 1, net_before: 0, batch_id: json.batch_id, batch_size: 1 });
  // visitor votes untouched; the public count is still the votes table only
  assert.deepEqual(voteRows(), votesBefore);
  assert.deepEqual(await publicTotals(), before);
  // the admin views show the two apart, and combined
  const alpha = (await call('launches')).json.launches.find(l => l.slug === 'alpha-tool');
  assert.deepEqual([alpha.votes, alpha.adjustment, alpha.adjusted], [1, 3, 4]);
  assert.equal((await call('overview')).json.totals.votes, 1, 'total votes are visitor votes only');
});

test('bulk: the default 40 for several Week 1 launches, in one transaction with one audit entry each and a shared batch', async () => {
  addVote('alpha-tool', 'h1', iso(NOW)); addVote('beta-tool', 'h2', iso(NOW));
  const before = await publicTotals(), votesBefore = voteRows();
  const slugs = ['alpha-tool', 'beta-tool', 'gamma-tool'];
  const { status, json } = await adjust({ slugs, delta: 40, reason: REASON });
  assert.equal(status, 201);
  assert.deepEqual(json.adjustments.map(a => [a.launch_slug, a.delta, a.organic, a.adjusted, a.batch_id]),
    [['alpha-tool', 40, 1, 41, json.batch_id], ['beta-tool', 40, 1, 41, json.batch_id], ['gamma-tool', 40, 0, 40, json.batch_id]]);
  const logs = db.rows('SELECT * FROM admin_audit_log ORDER BY id');
  assert.equal(logs.length, 3);
  const ids = db.rows('SELECT id, launch_slug FROM vote_adjustments ORDER BY id');
  logs.forEach((l, i) => {
    const d = JSON.parse(l.details);
    assert.deepEqual([l.target, d.adjustment_id, d.batch_size, d.batch_id, d.reason], [ids[i].launch_slug, ids[i].id, 3, json.batch_id, REASON], 'each entry points at its own row');
  });
  assert.deepEqual(voteRows(), votesBefore, 'no visitor vote was added, changed or removed');
  assert.deepEqual(await publicTotals(), before, 'the public leaderboard is unchanged');
  const list = (await call('launches?week=1')).json.launches;
  assert.deepEqual(list.map(l => [l.slug, l.votes, l.adjustment, l.adjusted]).sort(), [['alpha-tool', 1, 40, 41], ['beta-tool', 1, 40, 41], ['gamma-tool', 0, 40, 40]]);
  assert.deepEqual(list.map(l => [l.slug, l.rank]).sort(), [['alpha-tool', 1], ['beta-tool', 1], ['gamma-tool', 1]], 'public ranks still come from visitor votes');
});

test('bulk is all or nothing: one bad launch writes nothing at all', async () => {
  const cases = [
    [{ slugs: ['alpha-tool', 'no-such-tool'], delta: 40, reason: REASON }, 404, 'not_found'],
    [{ slugs: ['alpha-tool', 'Bad Slug'], delta: 40, reason: REASON }, 400, 'bad_slug'],
    [{ slugs: ['alpha-tool', 'alpha-tool'], delta: 40, reason: REASON }, 400, 'duplicate_slug'],
    [{ slugs: [], delta: 40, reason: REASON }, 400, 'bad_slug'],
    [{ slugs: 'alpha-tool', delta: 40, reason: REASON }, 400, 'bad_slug'],
    [{ slugs: Array.from({ length: 101 }, (_, i) => `tool-${i}`), delta: 40, reason: REASON }, 400, 'too_many'],
    [{ slugs: ['alpha-tool', 'beta-tool'], delta: -1, reason: REASON }, 400, 'below_zero'],
    [{ slugs: ['alpha-tool', 'beta-tool'], delta: 40 }, 400, 'bad_reason'],
  ];
  for (const [body, status, code] of cases) {
    const r = await adjust(body);
    assert.deepEqual([r.status, r.json.code], [status, code], JSON.stringify(body).slice(0, 80));
  }
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM admin_audit_log'), 0);
  // a failure inside the transaction rolls the whole batch back (here the database refuses the second row)
  db.sql("CREATE TRIGGER fail_second BEFORE INSERT ON vote_adjustments WHEN NEW.launch_slug = 'beta-tool' BEGIN SELECT RAISE(ABORT, 'boom'); END");
  assert.equal((await adjust({ slugs: ['alpha-tool', 'beta-tool'], delta: 40, reason: REASON })).status, 500);
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 0, 'the first row was rolled back too');
  assert.equal(count('SELECT COUNT(*) AS n FROM admin_audit_log'), 0);
});

test('adjustments are validated: reason, whole number, limits, launch, and never below zero', async () => {
  const bad = [
    [{ slug: 'alpha-tool', delta: 1, reason: 'short' }, 'bad_reason'],
    [{ slug: 'alpha-tool', delta: 1 }, 'bad_reason'],
    [{ slug: 'alpha-tool', delta: 1, reason: 'x'.repeat(501) }, 'bad_reason'],
    [{ slug: 'alpha-tool', delta: 1, reason: `${REASON}\u0000` }, 'bad_reason'],
    [{ slug: 'alpha-tool', delta: 0, reason: REASON }, 'bad_delta'],
    [{ slug: 'alpha-tool', delta: 1.5, reason: REASON }, 'bad_delta'],
    [{ slug: 'alpha-tool', delta: '5', reason: REASON }, 'bad_delta'],
    [{ slug: 'alpha-tool', delta: 1001, reason: REASON }, 'bad_delta'],
    [{ slug: 'Alpha Tool', delta: 1, reason: REASON }, 'bad_slug'],
    [{ delta: 1, reason: REASON }, 'bad_slug'],
    [{ slug: 'alpha-tool', delta: -1, reason: REASON }, 'below_zero'],
  ];
  for (const [body, code] of bad) assert.equal((await adjust(body)).json.code, code, JSON.stringify(body));
  assert.equal((await adjust({ slug: 'no-such-tool', delta: 1, reason: REASON })).status, 404);
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM admin_audit_log'), 0);
  assert.equal(cleanReason('  ok but with\nnewline inside  '), 'ok but with\nnewline inside');
  assert.equal(cleanDelta(-1000), -1000);
});

test('changes only from the admin page (origin and CSRF checks), JSON only, bounded body, rate limited', async () => {
  const body = { slug: 'alpha-tool', delta: 1, reason: REASON };
  assert.equal((await adjust(body, { headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await adjust(body, { headers: { origin: 'https://www.openorbia.com.evil.example' } })).status, 403);
  assert.equal((await adjust(body, { headers: { origin: 'null' } })).status, 403);
  assert.equal((await adjust(body, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await adjust(body, { headers: { 'sec-fetch-site': 'same-site' } })).status, 403);
  // a plain HTML form cannot send JSON, so a cross-site form post is refused here too
  assert.equal((await adjust(JSON.stringify(body), { headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await adjust(JSON.stringify(body), { headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status, 415);
  assert.equal((await adjust('{not json')).status, 400);
  assert.equal((await adjust(JSON.stringify({ ...body, pad: 'x'.repeat(17000) }))).status, 400);
  // a POST without any Origin header is refused too
  const request = new Request('https://www.openorbia.com/api/admin/adjustments', { method: 'POST', headers: { 'Cf-Access-Jwt-Assertion': await token(), 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await handleAdmin({ request, env, now: NOW, fetcher })).status, 403);
  // revert has the same guard
  assert.equal((await revert({ id: 1, reason: REASON }, { headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 0);
  let last;
  for (let i = 0; i < 31; i++) last = await adjust(body);
  assert.equal(last.status, 429);
  assert.ok(Number(last.headers.get('retry-after')) > 0);
  // the unreadable bodies above passed the origin and type checks, so they counted against the budget of 30 (and wrote nothing)
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 28);
  // another admin has their own budget
  assert.equal((await adjust(body, { tok: await token({ email: 'helper@example.com' }) })).status, 201);
});

test('reverting keeps the row, records who and why, is logged, keeps the original audit entry, and cannot happen twice', async () => {
  await adjust({ slug: 'alpha-tool', delta: 4, reason: REASON });
  const id = db.rows('SELECT id FROM vote_adjustments')[0].id;
  const created = { ...db.rows('SELECT * FROM admin_audit_log')[0] };
  assert.equal((await revert({ id, reason: 'short' })).json.code, 'bad_reason');
  const r = await revert({ id, reason: 'Entered against the wrong launch' });
  assert.equal(r.status, 200);
  assert.equal(r.json.reverted, 1);
  const row = db.rows('SELECT * FROM vote_adjustments WHERE id = ?', id)[0];
  assert.deepEqual([row.delta, row.reason, row.reverted_by, row.revert_reason, row.reverted_at], [4, REASON, ADMIN, 'Entered against the wrong launch', iso(NOW)]);
  const logs = db.rows('SELECT * FROM admin_audit_log ORDER BY id').map(l => ({ ...l }));
  assert.deepEqual(logs.map(a => a.action), ['adjustment.create', 'adjustment.revert']);
  assert.deepEqual(logs[0], created, 'the original entry is unchanged');
  assert.deepEqual(JSON.parse(logs[1].details), { adjustment_id: id, delta: 4, reason: 'Entered against the wrong launch', batch_id: row.batch_id });
  assert.equal((await call('launches')).json.launches.find(l => l.slug === 'alpha-tool').adjustment, 0);
  assert.equal((await revert({ id, reason: 'Entered against the wrong launch' })).status, 409);
  assert.equal((await revert({ id: 999, reason: 'Entered against the wrong launch' })).status, 404);
  for (const bad of [{ id: '1' }, { id: 0 }, { ids: [] }, { ids: [1, 1] }, { ids: 'x' }, {}]) {
    assert.equal((await revert({ ...bad, reason: 'Entered against the wrong launch' })).json.code, 'bad_id', JSON.stringify(bad));
  }
  assert.equal(count('SELECT COUNT(*) AS n FROM admin_audit_log'), 2);
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 1, 'nothing is ever deleted');
});

test('a whole bulk batch can be reverted at once; the rows and their history stay', async () => {
  addVote('alpha-tool', 'h1', iso(NOW));
  const before = await publicTotals();
  const { json } = await adjust({ slugs: ['alpha-tool', 'beta-tool', 'gamma-tool'], delta: 40, reason: REASON });
  const ids = json.adjustments.map(a => a.id);
  const r = await revert({ ids, reason: 'The whole batch was a mistake' });
  assert.equal(r.status, 200);
  assert.equal(r.json.reverted, 3);
  assert.ok(r.json.adjustments.every(a => a.reverted_by === ADMIN && a.revert_reason === 'The whole batch was a mistake'));
  assert.deepEqual(db.rows('SELECT action FROM admin_audit_log ORDER BY id').map(a => a.action),
    ['adjustment.create', 'adjustment.create', 'adjustment.create', 'adjustment.revert', 'adjustment.revert', 'adjustment.revert']);
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 3);
  assert.ok((await call('launches')).json.launches.every(l => l.adjustment === 0));
  assert.deepEqual(await publicTotals(), before);
  // a set that includes an already reverted row is refused as a whole
  const second = (await adjust({ slug: 'alpha-tool', delta: 5, reason: REASON })).json.adjustments[0].id;
  assert.equal((await revert({ ids: [second, ids[0]], reason: 'Entered against the wrong launch' })).status, 409);
  assert.equal(db.rows('SELECT reverted_at FROM vote_adjustments WHERE id = ?', second)[0].reverted_at, null);
});

test('a revert that would take a combined total below zero is refused', async () => {
  addVote('alpha-tool', 'h1', iso(NOW));
  await adjust({ slug: 'alpha-tool', delta: 5, reason: REASON });
  await adjust({ slug: 'alpha-tool', delta: -6, reason: REASON });   // 1 + 5 - 6 = 0
  const plus = db.rows('SELECT id FROM vote_adjustments WHERE delta = 5')[0].id;
  assert.equal((await revert({ id: plus, reason: 'Entered against the wrong launch' })).json.code, 'below_zero');
});

test('the public site is untouched: votes, the leaderboard and the vote API behave exactly as before', async () => {
  const { handleVote } = await import('../lib/vote.js');
  await adjust({ slugs: ['alpha-tool', 'beta-tool'], delta: 40, reason: REASON });
  const request = new Request('https://www.openorbia.com/api/vote', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.9', 'user-agent': 'T/1' }, body: JSON.stringify({ slug: 'alpha-tool' }) });
  const res = await (await handleVote({ request, env, now: NOW })).json();
  assert.deepEqual([res.ok, res.count], [true, 1], 'the vote API counts visitor votes only');
  assert.deepEqual((await listWeek(db, 1)).map(l => [l.slug, l.votes]), [['alpha-tool', 1], ['beta-tool', 0], ['gamma-tool', 0]]);
  for (const f of ['lib/launches.js', 'lib/vote.js', 'lib/results.js', 'lib/stats.js', 'lib/winners.js', 'lib/home-winners.js', 'lib/pages.js']) {
    assert.ok(!readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes('vote_adjustments'), `${f} never reads adjustments`);
  }
});

test('the database itself refuses an adjustment without a real reason or with a zero or huge delta', () => {
  const ins = (delta, reason) => () => db.sql(`INSERT INTO vote_adjustments (launch_slug, delta, reason, admin_email) VALUES ('alpha-tool', ${delta}, '${reason}', 'a@b.c')`);
  assert.throws(ins(0, 'a long enough reason'), /CHECK/);
  assert.throws(ins(5000, 'a long enough reason'), /CHECK/);
  assert.throws(ins(1, '   short   '), /CHECK/);
});

// ---- migration ----

// what scripts/migrate.mjs does with each migration
const migrate = d => { for (const m of MIGRATIONS) if (d.prepare(m.applied).get().n === 0) { d.exec(m.sql); assert.equal(d.prepare(m.applied).get().n, 1, m.name); } };
const cols = (d, t) => d.prepare(`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${t}') ORDER BY cid`).all().map(r => ({ ...r }));
const schemaText = () => readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');

test('the admin migrations bring an existing database to schema.sql, only add, keep existing data, and are safe to run again', () => {
  const schema = schemaText();
  const start = schema.indexOf('-- Admin vote adjustments');
  assert.ok(start > 0);
  const old = new DatabaseSync(':memory:');
  old.exec(schema.slice(0, start));
  old.exec("INSERT INTO launches (slug, name, tagline, description, category, maker_name, license, launch_week, launch_date) VALUES ('a', 'A', 't', 'd', 'sec', 'm', 'MIT', 1, '2026-11-23')");
  old.exec("INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('a', 'h', '2026-11-23 10:00:00')");
  const snapshot = () => ({ launches: old.prepare('SELECT * FROM launches').all().map(r => ({ ...r })), votes: old.prepare('SELECT * FROM votes').all().map(r => ({ ...r })) });
  const before = snapshot();
  migrate(old);
  migrate(old);   // a second run changes nothing
  assert.deepEqual(snapshot(), before, 'existing launches and votes are untouched');
  const fresh = new DatabaseSync(':memory:');
  fresh.exec(schema);
  for (const t of ['vote_adjustments', 'admin_audit_log']) assert.deepEqual(cols(old, t), cols(fresh, t), t);
  const mine = MIGRATIONS.filter(m => /vote_adjustments|admin_audit/.test(m.name));
  assert.equal(mine.length, 5);
  assert.equal(new Set(MIGRATIONS.map(m => m.name)).size, MIGRATIONS.length);
  for (const m of mine) {
    assert.ok(!/\b(DROP|DELETE|UPDATE|INSERT|RENAME)\b/i.test(m.sql), `${m.name} only adds`);
    assert.ok(!/\bALTER\b/i.test(m.sql) || /^ALTER TABLE vote_adjustments ADD COLUMN \w+ TEXT$/.test(m.sql), `${m.name}: the only ALTER adds a column to the new table`);
    assert.ok(!/\b(votes|launches)\b/.test(m.sql.replace(/vote_adjustments/g, '')), `${m.name} never touches votes or launches`);
  }
});

test('a vote_adjustments table from before batch_id gets the column, and its rows are kept', () => {
  const schema = schemaText();
  const d = new DatabaseSync(':memory:');
  d.exec(schema.slice(0, schema.indexOf('-- Admin vote adjustments')));
  d.exec("CREATE TABLE vote_adjustments (id INTEGER PRIMARY KEY AUTOINCREMENT, launch_slug TEXT NOT NULL, delta INTEGER NOT NULL CHECK (delta <> 0 AND delta BETWEEN -1000 AND 1000), reason TEXT NOT NULL CHECK (length(trim(reason)) >= 10), admin_email TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), reverted_at TEXT, reverted_by TEXT, revert_reason TEXT)");
  d.exec("INSERT INTO vote_adjustments (launch_slug, delta, reason, admin_email) VALUES ('a', 5, 'an older adjustment', 'x@y.z')");
  migrate(d);
  assert.ok(cols(d, 'vote_adjustments').some(c => c.name === 'batch_id'));
  assert.equal(d.prepare('SELECT COUNT(*) AS n FROM vote_adjustments').get().n, 1);
});

// ---- "Did this work for you?" notes (added 2026-12-20) ----

const addFeedback = (slug, hash, outcome, note, status = 'new') => db.prepare("INSERT INTO tool_feedback (slug, visitor_hash, outcome, note, status) VALUES (?, ?, ?, ?, ?)").bind(slug, hash, outcome, note, status).run();

test('feedback: the list shows notes by status and the answers per tool', async () => {
  addFeedback('ollama', 'h1', 'worked', 'Needs 8 GB of RAM');
  addFeedback('ollama', 'h2', 'stuck', '');
  addFeedback('ollama', 'h3', 'worked', 'Approved note', 'approved');
  addFeedback('jan', 'h4', 'stuck', 'Hidden note', 'hidden');
  let r = await call('feedback');
  assert.equal(r.status, 200);
  assert.equal(r.json.status, 'new');
  assert.deepEqual(r.json.notes.map(n => n.note), ['Needs 8 GB of RAM']);
  assert.ok(!('visitor_hash' in r.json.notes[0]));
  assert.deepEqual(r.json.tools.find(t => t.slug === 'ollama'), { slug: 'ollama', worked: 2, stuck: 1, waiting: 1 });
  r = await call('feedback?status=approved');
  assert.deepEqual(r.json.notes.map(n => n.note), ['Approved note']);
  r = await call('feedback?status=nonsense');
  assert.equal(r.json.status, 'new');
});

test('feedback: approving or hiding a note changes its status and writes the audit log in the same step', async () => {
  addFeedback('ollama', 'h1', 'worked', 'Needs 8 GB of RAM');
  const id = db.rows("SELECT rowid AS id FROM tool_feedback")[0].id;
  let r = await call('feedback/status', { method: 'POST', body: { id, status: 'approved' } });
  assert.equal(r.status, 200);
  assert.equal(db.rows('SELECT status FROM tool_feedback')[0].status, 'approved');
  const [entry] = db.rows("SELECT * FROM admin_audit_log WHERE action = 'feedback.status'");
  assert.equal(entry.admin_email, ADMIN); assert.equal(entry.target, 'ollama');
  assert.deepEqual(JSON.parse(entry.details), { id, from: 'new', to: 'approved' });
  r = await call('feedback/status', { method: 'POST', body: { id, status: 'hidden' } });
  assert.equal(db.rows('SELECT status FROM tool_feedback')[0].status, 'hidden');
  assert.equal((await call('feedback/status', { method: 'POST', body: { id, status: 'shown' } })).status, 400);
  assert.equal((await call('feedback/status', { method: 'POST', body: { id: 999, status: 'hidden' } })).status, 404);
  assert.equal((await call('feedback/status', { method: 'POST', body: { id: '1', status: 'hidden' } })).status, 400);
  assert.equal((await call('feedback/status', { method: 'POST', body: { id, status: 'approved' }, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await call('feedback/status', { method: 'POST', body: { id, status: 'approved' }, tok: null })).status, 401);
});

test('feedback: before the migration the list says the table is missing instead of failing', async () => {
  db.sql('DROP TABLE tool_feedback');
  const r = await call('feedback');
  assert.equal(r.status, 200);
  assert.equal(r.json.missing, true);
});
