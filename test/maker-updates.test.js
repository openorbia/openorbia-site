// Launch emails to makers who asked for them (lib/maker-updates.js): the opt-in box, the status-page switch, and Send on the board.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handleAdmin } from '../lib/admin-api.js';
import { resetKeyCache } from '../lib/admin-auth.js';
import { checkSubmission } from '../lib/forms.js';
import { renderSubmit } from '../lib/form-pages.js';
import { statusResponse, updatesPost } from '../lib/submit-status.js';
import { updateEmail, matchLaunch } from '../lib/maker-updates.js';
import { launchOpensAt, launchClosesAt } from '../lib/time.js';
import { createDb, addLaunch } from './helpers/d1.js';

const TEAM = 'openorbia-test.cloudflareaccess.com', AUD = 'aud-tag-0123456789', ADMIN = 'founder@example.com';
const OPEN = launchOpensAt('2026-11-23') + 86400000;            // week 1 open
const NEXT_MONDAY = launchClosesAt('2026-11-23') + 3600000;     // week 2 open, week 1 closed
const b64url = buf => Buffer.from(buf).toString('base64url');
const key = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', key.publicKey)), kid: 'k1' };
async function token(now) {
  const header = b64url(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ aud: [AUD], email: ADMIN, iss: `https://${TEAM}`, iat: Math.floor(now / 1000) - 10, exp: Math.floor(now / 1000) + 3600 }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(sig)}`;
}
let db, env, sentMail;
const fetcher = async (url, init) => {
  if (String(url).includes('brevo')) { sentMail.push(JSON.parse(init.body)); return new Response('{}', { status: 201 }); }
  return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json' } });
};
async function call(path, body, now) {
  const headers = new Headers({ 'Cf-Access-Jwt-Assertion': await token(now) });
  if (body !== undefined) { headers.set('content-type', 'application/json'); headers.set('origin', 'https://www.openorbia.com'); }
  const request = new Request(`https://www.openorbia.com/api/admin/${path}`, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await handleAdmin({ request, env, now, fetcher });
  return { status: res.status, json: await res.json() };
}
const TOK = 'tok_aaaaaaaaaaaaaaaaaaaaaaaa', TOK2 = 'tok_bbbbbbbbbbbbbbbbbbbbbbbb';
beforeEach(async () => {
  resetKeyCache(); sentMail = [];
  db = createDb();
  addLaunch(db, { slug: 'alpha-tool', name: 'Alpha Tool', category: 'sec', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'beta-tool', name: 'Beta Tool', category: 'sec', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'gamma-tool', name: 'Gamma Tool', category: 'sec', launch_week: 2, launch_date: '2026-11-30' });
  const ins = db.prepare(`INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level, status, week_date, status_token, updates_ok)
    VALUES (?, 'https://x.example', 'Mia', ?, 'sec', 'MIT', '', 'no', 'selfhost', 'none', 'confirmed', '2026-11-23', ?, ?)`);
  await ins.bind('Alpha Tool', 'mia@example.com', TOK, 1).run();
  await ins.bind('Beta Tool', 'bo@example.com', TOK2, 0).run();   // did not ask: never emailed
  env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: ADMIN, VOTE_SECRET: 'test-secret-0123456789abcdef', BREVO_API_KEY: 'k', DB: db };
});

test('the submit form has an unticked opt-in box, and only a ticked box (true) opts in', () => {
  const html = renderSubmit({ siteKey: 'k' });
  assert.match(html, /<input type="checkbox" name="updates_ok" id="updates_ok">/);
  const base = { tool_name: 'T', maker_name: 'M', url: 'https://t.example', email: 'm@example.com', free_kind: 'open_source', card_required: 'no', paid_level: 'none' };
  assert.equal(checkSubmission({ ...base, updates_ok: true }).value.updates_ok, true);
  for (const v of [undefined, false, 'true', 'on', 1]) assert.equal(checkSubmission({ ...base, updates_ok: v }).value.updates_ok, false);
});

test('"you are live" goes only to makers who asked, once, with the stop link; the audit log has the count, not addresses', async () => {
  const p = await call('updates?kind=live', undefined, OPEN);
  assert.deepEqual(p.json.tools, ['Alpha Tool']);
  const r = await call('updates/send', { kind: 'live' }, OPEN);
  assert.equal(r.json.sent, 1);
  assert.equal(sentMail.length, 1);
  assert.deepEqual(sentMail[0].to, [{ email: 'mia@example.com' }]);
  assert.match(sentMail[0].textContent, /Alpha Tool is live/);
  assert.match(sentMail[0].textContent, new RegExp(`/submit/status/\\?t=${TOK}`));
  assert.ok(sentMail[0].headers['List-Unsubscribe'].includes(TOK));
  assert.equal((await call('updates/send', { kind: 'live' }, OPEN)).json.sent, 0, 'never twice');
  const log = db.rows("SELECT details FROM admin_audit_log WHERE action = 'updates.send'");
  assert.ok(log.length && !log.some(l => l.details.includes('@')));
});

test('results go out on the Monday after, for the week that closed; not while it is open', async () => {
  assert.equal((await call('updates?kind=results', undefined, OPEN)).status, 409);
  await db.prepare("INSERT INTO votes (launch_slug, voter_hash) VALUES ('alpha-tool', 'v1')").run();
  const r = await call('updates/send', { kind: 'results' }, NEXT_MONDAY);
  assert.equal(r.json.sent, 1, JSON.stringify(r.json));
  assert.match(sentMail[0].textContent, /Voting for Launch Week 1 has closed\.[\s\S]*#1 in .* with 1 upvote\./);
});

test('the maker turns launch emails off and on from the status page', async () => {
  let page = await (await statusResponse({ request: new Request(`https://www.openorbia.com/submit/status/?t=${TOK}`), env })).text();
  assert.match(page, /Launch emails: on/);
  const post = v => updatesPost({ request: new Request(`https://www.openorbia.com/submit/status/?t=${TOK}`, { method: 'POST', headers: { origin: 'https://www.openorbia.com', 'content-type': 'application/x-www-form-urlencoded' }, body: `updates=${v}` }), env });
  assert.equal((await post('off')).status, 303);
  page = await (await statusResponse({ request: new Request(`https://www.openorbia.com/submit/status/?t=${TOK}`), env })).text();
  assert.match(page, /Launch emails: off/);
  assert.equal((await call('updates?kind=live', undefined, OPEN)).json.tools.length, 0);
  const evil = await updatesPost({ request: new Request(`https://www.openorbia.com/submit/status/?t=${TOK}`, { method: 'POST', headers: { origin: 'https://evil.example' }, body: 'updates=on' }), env });
  assert.equal(evil.status, 403);
});

test('emails escape what makers typed, and submissions match their launch by name or link', () => {
  const m = updateEmail('live', { row: { maker_name: '<b>x</b>', status_token: TOK }, launch: { slug: 's', name: 'S', launch_week: 1, launch_date: '2026-11-23' } });
  assert.ok(!m.html.includes('<b>x</b>'));
  assert.equal(matchLaunch({ tool_name: 'Other name', url: 'https://github.com/a/b/' }, [{ slug: 'q', repo_url: 'https://github.com/a/b' }]).slug, 'q');
});

test('both launch emails offer the badge as optional, link the maker kit, and never ask for upvotes', () => {
  const launch = { slug: 's', name: 'S', launch_week: 3, launch_date: '2026-12-07', rank: 2, votes: 5, category: 'biz' };
  for (const kind of ['live', 'results']) {
    const m = updateEmail(kind, { row: { maker_name: 'M', status_token: TOK }, launch });
    assert.match(m.text, /Optional: .*badge/, `${kind}: badge offered as optional`);
    assert.ok(m.text.split(/\s+/).includes('https://www.openorbia.com/launch/s/kit/'), `${kind}: links the kit`);   // whole words, not a substring
    assert.ok(!/upvote (us|me|it)|please (vote|upvote)|ask .* to (vote|upvote)/i.test(m.text), `${kind}: no vote asks`);
  }
});
