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

async function call(path, { method = 'GET', body, tok, headers = {}, host = 'https://openorbia.com', e = env, now = NOW } = {}) {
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
  const r = await authorizeAdmin(new Request('https://openorbia.com/admin/', { headers: { 'Cf-Access-Jwt-Assertion': await token() } }), env, { now: NOW, fetcher });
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
  for (const host of ['https://openorbia.com', 'https://pr-9.openorbia.pages.dev', 'https://localhost.evil.com']) {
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
  const res = await apiEntry({ request: new Request('https://openorbia.com/api/admin/overview'), env });
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

// ---- the page ----

test('/admin/ draws the dashboard only for an admin, without inline scripts, and is never indexed or cached', async () => {
  const denied = await adminPageResponse({ request: new Request('https://openorbia.com/admin/'), env, now: NOW, fetcher });
  assert.equal(denied.status, 401);
  assert.ok(!(await denied.text()).includes('admin.js'), 'the denied page loads no dashboard script');
  const res = await adminPageResponse({ request: new Request('https://openorbia.com/admin/', { headers: { 'Cf-Access-Jwt-Assertion': await token() } }), env, now: NOW, fetcher });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  assert.match(res.headers.get('x-robots-tag'), /noindex/);
  const html = await res.text();
  assert.ok(html.includes(ADMIN));
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<script src="\/assets\/admin\.js\?v=[0-9a-f]{10}" defer><\/script>/);
  assert.equal([...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/g)].length, 0, 'no inline scripts');
  for (const nav of ['overview', 'launches', 'votes', 'analytics', 'adjustments', 'audit']) assert.ok(html.includes(`href="#${nav}"`), nav);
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
const REASON = 'Correcting a counting error found during manual review';

test('an adjustment is stored apart from votes, with reason, admin and time, logged in the audit trail, and public totals do not change', async () => {
  addVote('alpha-tool', 'h1', iso(NOW));
  const before = (await listWeek(db, 1)).map(l => [l.slug, l.votes]);
  const votesBefore = db.rows('SELECT * FROM votes').map(r => ({ ...r }));
  const { status, json } = await adjust({ slug: 'alpha-tool', delta: 3, reason: `  ${REASON}  ` });
  assert.equal(status, 201);
  assert.deepEqual([json.organic, json.adjustment_net, json.adjusted], [1, 3, 4]);
  const row = db.rows('SELECT * FROM vote_adjustments')[0];
  assert.deepEqual({ slug: row.launch_slug, delta: row.delta, reason: row.reason, admin: row.admin_email, at: row.created_at, reverted: row.reverted_at },
    { slug: 'alpha-tool', delta: 3, reason: REASON, admin: ADMIN, at: iso(NOW), reverted: null });
  const log = db.rows('SELECT * FROM admin_audit_log')[0];
  assert.equal(log.action, 'adjustment.create');
  assert.equal(log.admin_email, ADMIN);
  assert.deepEqual(JSON.parse(log.details), { adjustment_id: row.id, delta: 3, reason: REASON, organic_votes: 1, net_before: 0 });
  // visitor votes untouched; the public count is still the votes table only
  assert.deepEqual(db.rows('SELECT * FROM votes').map(r => ({ ...r })), votesBefore);
  assert.deepEqual((await listWeek(db, 1)).map(l => [l.slug, l.votes]), before);
  // the admin views show it separately
  const alpha = (await call('launches')).json.launches.find(l => l.slug === 'alpha-tool');
  assert.deepEqual([alpha.votes, alpha.adjustment, alpha.adjusted], [1, 3, 4]);
  assert.equal((await call('overview')).json.totals.votes, 1, 'total votes are visitor votes only');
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
    [{ slug: 'alpha-tool', delta: -1, reason: REASON }, 'below_zero'],
  ];
  for (const [body, code] of bad) assert.equal((await adjust(body)).json.code, code, JSON.stringify(body));
  assert.equal((await adjust({ slug: 'no-such-tool', delta: 1, reason: REASON })).status, 404);
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 0);
  assert.equal(count('SELECT COUNT(*) AS n FROM admin_audit_log'), 0);
  assert.equal(cleanReason('  ok but with\nnewline inside  '), 'ok but with\nnewline inside');
  assert.equal(cleanDelta(-1000), -1000);
});

test('changes only from the admin page: same origin, JSON, small body, rate limited', async () => {
  const body = { slug: 'alpha-tool', delta: 1, reason: REASON };
  assert.equal((await adjust(body, { headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await adjust(body, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await adjust(JSON.stringify(body), { headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await adjust('{not json')).status, 400);
  assert.equal((await adjust(JSON.stringify({ ...body, pad: 'x'.repeat(5000) }))).status, 400);
  // a POST without any Origin header is refused too
  const request = new Request('https://openorbia.com/api/admin/adjustments', { method: 'POST', headers: { 'Cf-Access-Jwt-Assertion': await token(), 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await handleAdmin({ request, env, now: NOW, fetcher })).status, 403);
  let last;
  for (let i = 0; i < 31; i++) last = await adjust(body);
  assert.equal(last.status, 429);
  // the two unreadable bodies above counted against the budget of 30 (they passed the origin and type checks) and wrote nothing
  assert.equal(count('SELECT COUNT(*) AS n FROM vote_adjustments'), 28);
});

test('reverting keeps the row, records who and why, is logged, and cannot happen twice', async () => {
  await adjust({ slug: 'alpha-tool', delta: 4, reason: REASON });
  const id = db.rows('SELECT id FROM vote_adjustments')[0].id;
  assert.equal((await call('adjustments/revert', { method: 'POST', body: { id, reason: 'short' } })).json.code, 'bad_reason');
  const r = await call('adjustments/revert', { method: 'POST', body: { id, reason: 'Entered against the wrong launch' } });
  assert.equal(r.status, 200);
  const row = db.rows('SELECT * FROM vote_adjustments WHERE id = ?', id)[0];
  assert.deepEqual([row.delta, row.reverted_by, row.revert_reason, row.reverted_at], [4, ADMIN, 'Entered against the wrong launch', iso(NOW)]);
  assert.deepEqual(db.rows('SELECT action FROM admin_audit_log ORDER BY id').map(a => a.action), ['adjustment.create', 'adjustment.revert']);
  assert.equal((await call('launches')).json.launches.find(l => l.slug === 'alpha-tool').adjustment, 0);
  assert.equal((await call('adjustments/revert', { method: 'POST', body: { id, reason: 'Entered against the wrong launch' } })).status, 409);
  assert.equal((await call('adjustments/revert', { method: 'POST', body: { id: 999, reason: 'Entered against the wrong launch' } })).status, 404);
  assert.equal((await call('adjustments/revert', { method: 'POST', body: { id: '1', reason: 'Entered against the wrong launch' } })).json.code, 'bad_id');
  assert.equal(count('SELECT COUNT(*) AS n FROM admin_audit_log'), 2);
  assert.equal((await call('audit')).json.entries[0].details.adjustment_id, id);
});

test('the database itself refuses an adjustment without a real reason or with a zero or huge delta', () => {
  const ins = (delta, reason) => () => db.sql(`INSERT INTO vote_adjustments (launch_slug, delta, reason, admin_email) VALUES ('alpha-tool', ${delta}, '${reason}', 'a@b.c')`);
  assert.throws(ins(0, 'a long enough reason'), /CHECK/);
  assert.throws(ins(5000, 'a long enough reason'), /CHECK/);
  assert.throws(ins(1, '   short   '), /CHECK/);
});

// ---- migration ----

test('the admin migrations create the tables on an existing database, are skipped once applied, and match schema.sql', () => {
  const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  const start = schema.indexOf('-- Admin vote adjustments');
  assert.ok(start > 0);
  const old = new DatabaseSync(':memory:');
  old.exec(schema.slice(0, start));
  const mine = MIGRATIONS.filter(m => /vote_adjustments|admin_audit/.test(m.name));
  assert.equal(mine.length, 4);
  for (const m of mine) { assert.equal(old.prepare(m.applied).get().n, 0, m.name); old.exec(m.sql); assert.equal(old.prepare(m.applied).get().n, 1, m.name); }
  const fresh = new DatabaseSync(':memory:');
  fresh.exec(schema);
  for (const t of ['vote_adjustments', 'admin_audit_log']) {
    const cols = d => d.prepare(`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${t}') ORDER BY cid`).all().map(r => ({ ...r }));
    assert.deepEqual(cols(old), cols(fresh), t);
  }
  assert.equal(new Set(MIGRATIONS.map(m => m.name)).size, MIGRATIONS.length);
  for (const m of mine) assert.ok(!/\b(DROP|DELETE|UPDATE|ALTER)\b/i.test(m.sql), `${m.name} only adds`);
});
