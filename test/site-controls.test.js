// The admin dashboard's Launch Week board and Site switches (#week, #site): the announcement bar, the form switches and hidden
// launches (lib/site-settings.js, lib/admin-api.js), and how the public site follows them.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleAdmin } from '../lib/admin-api.js';
import { resetKeyCache } from '../lib/admin-auth.js';
import { getLaunch, listWeek } from '../lib/launches.js';
import { handleVote } from '../lib/vote.js';
import { cleanAnnouncement, cleanLink, whenOn, siteResponse, readSettings, SWITCHES } from '../lib/site-settings.js';
import { sitemapResponse } from '../lib/seo.js';
import { launchOpensAt } from '../lib/time.js';
import { NAV } from '../lib/admin-page.js';
import { createDb, addLaunch } from './helpers/d1.js';

const TEAM = 'openorbia-test.cloudflareaccess.com', AUD = 'aud-tag-0123456789', ADMIN = 'founder@example.com';
const NOW = launchOpensAt('2026-11-23') + 2 * 86400000;
const b64url = buf => Buffer.from(buf).toString('base64url');
const RSA = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const key = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', key.publicKey)), kid: 'k1' };
const fetcher = async () => new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json' } });
async function token() {
  const header = b64url(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ aud: [AUD], email: ADMIN, iss: `https://${TEAM}`, iat: Math.floor(NOW / 1000) - 10, exp: Math.floor(NOW / 1000) + 3600 }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(sig)}`;
}

let db, env;
beforeEach(() => {
  resetKeyCache();
  db = createDb();
  addLaunch(db, { slug: 'alpha-tool', name: 'Alpha Tool', category: 'sec', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'beta-tool', name: 'Beta Tool', category: 'sec', launch_week: 1, launch_date: '2026-11-23' });
  env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: ADMIN, VOTE_SECRET: 'test-secret-0123456789abcdef', DB: db };
});

async function call(path, body) {
  const headers = new Headers({ 'Cf-Access-Jwt-Assertion': await token() });
  if (body !== undefined) { headers.set('content-type', 'application/json'); headers.set('origin', 'https://www.openorbia.com'); }
  const request = new Request(`https://www.openorbia.com/api/admin/${path}`, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await handleAdmin({ request, env, now: NOW, fetcher });
  return { status: res.status, json: await res.json() };
}
const audit = () => db.rows('SELECT action, target FROM admin_audit_log ORDER BY id').map(r => `${r.action} ${r.target}`);

test('the dashboard has the Launch Week board and Site switches', () => {
  const keys = NAV.map(([k]) => k);
  assert.ok(keys.includes('week') && keys.includes('site'));
});

test('with nothing saved (or before the migration) everything is on and nothing is hidden', async () => {
  const s = await readSettings(db);
  assert.deepEqual(s.switches, Object.fromEntries(Object.keys(SWITCHES).map(k => [k, true])));
  assert.deepEqual(s.hidden, []);
  assert.equal(s.announcement.on, false);
  const broken = { prepare: () => ({ all: async () => { throw new Error('no such table: site_settings'); } }) };
  assert.equal((await readSettings(broken)).switches.voting, true);
  let ran = false;
  await whenOn('voting', () => { ran = true; return new Response('ok'); })({ env: { DB: broken } });
  assert.ok(ran, 'a form works as before when the table is missing');
});

test('the announcement is checked: length, a link on this site or https only, and a message before it goes on', () => {
  assert.equal(cleanLink('/launches/'), '/launches/');
  assert.equal(cleanLink('https://example.com/x'), 'https://example.com/x');
  for (const bad of ['javascript:alert(1)', '//evil.example', 'http://example.com', '/x"onmouseover=1', 'data:text/html,hi']) assert.equal(cleanLink(bad), null, bad);
  assert.match(cleanAnnouncement({ on: true, text: '' }).problem, /message/);
  assert.match(cleanAnnouncement({ on: true, text: 'x'.repeat(161) }).problem, /160/);
  assert.match(cleanAnnouncement({ on: true, text: 'Hi', link: 'javascript:x' }).problem, /link/);
  assert.deepEqual(cleanAnnouncement({ on: true, label: '  Live   now ', text: ' Week 6\nis live ', link: '/launches/' }), { value: { on: true, label: 'Live now', text: 'Week 6 is live', link: '/launches/' }, problem: '' });
});

test('saving the announcement puts it in GET /api/site, logs it, and the public answer carries nothing else', async () => {
  const r = await call('site/announcement', { on: true, label: 'Live now', text: 'Week 6 is live', link: '/launches/' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  await call('site/hide', { slug: 'beta-tool', reason: 'Spam check pending' });
  const pub = await (await siteResponse({ env })).json();
  assert.deepEqual(pub.announcement, { label: 'Live now', text: 'Week 6 is live', link: '/launches/' });
  assert.deepEqual(Object.keys(pub).sort(), ['announcement', 'ok', 'switches']);
  assert.ok(!JSON.stringify(pub).includes('beta-tool') && !JSON.stringify(pub).includes(ADMIN), 'no hidden list, no admin email');
  assert.deepEqual(audit(), ['site.announcement on', 'launch.hide beta-tool']);
  assert.equal((await call('site/announcement', { on: true, text: 'x', link: 'javascript:alert(1)' })).status, 400);
});

test('a paused switch stops its form with a plain 503, and turning it back on restores it', async () => {
  assert.equal((await call('site/switch', { key: 'voting', on: false })).status, 200);
  let ran = false;
  const handler = whenOn('voting', () => { ran = true; return new Response('ok'); });
  const res = await handler({ env });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, 'voting_paused');
  assert.equal(ran, false);
  assert.equal((await call('site/switch', { key: 'voting', on: true })).status, 200);
  assert.equal((await handler({ env })).status, 200);
  assert.equal((await call('site/switch', { key: 'everything', on: false })).status, 400);
  assert.equal((await call('site/switch', { key: 'voting', on: 'no' })).status, 400);
  assert.deepEqual(audit(), ['site.switch voting', 'site.switch voting']);
});

test('every public form is behind its switch', () => {
  for (const [file, key] of [['vote', 'voting'], ['submit', 'submissions'], ['help', 'help'], ['feedback', 'feedback']]) {
    const src = readFileSync(new URL(`../functions/api/${file}.js`, import.meta.url), 'utf8');
    assert.match(src, new RegExp(`onRequestPost = whenOn\\('${key}'`), file);
  }
});

test('a hidden launch leaves its page, the week, the ranking, voting and the sitemap, keeps its votes, and comes back on unhide', async () => {
  db.prepare('INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES (?, ?, ?)').bind('beta-tool', 'h1', new Date(NOW).toISOString()).run();
  assert.equal((await call('site/hide', { slug: 'beta-tool', reason: 'no' })).status, 400, 'a reason is required');
  assert.equal((await call('site/hide', { slug: 'nope-tool', reason: 'Spam check pending' })).status, 404);
  assert.equal((await call('site/hide', { slug: 'beta-tool', reason: 'Spam check pending' })).status, 200);
  assert.equal((await call('site/hide', { slug: 'beta-tool', reason: 'Spam check pending' })).status, 409);
  assert.equal(await getLaunch(db, 'beta-tool'), null);
  assert.ok(await getLaunch(db, 'beta-tool', { includeHidden: true }));
  assert.deepEqual((await listWeek(db, 1, { now: NOW })).map(l => l.slug), ['alpha-tool']);
  assert.equal((await listWeek(db, 1, { now: NOW, includeHidden: true })).length, 2);
  const vote = await handleVote({ request: new Request('https://www.openorbia.com/api/vote', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://www.openorbia.com', 'cf-connecting-ip': '203.0.113.9', 'user-agent': 't' }, body: JSON.stringify({ slug: 'beta-tool' }) }), env, now: NOW });
  assert.equal(vote.status, 404);
  const xml = await (await sitemapResponse({ env, now: NOW })).text();
  assert.ok(xml.includes('/launch/alpha-tool/') && !xml.includes('/launch/beta-tool/'));
  assert.equal(db.rows("SELECT COUNT(*) AS n FROM votes WHERE launch_slug = 'beta-tool'")[0].n, 1, 'votes are kept');
  const detail = await call('launches/beta-tool');
  assert.equal(detail.json.launch.hidden.reason, 'Spam check pending');
  assert.equal((await call('site/unhide', { slug: 'beta-tool', reason: 'Checked: it is fine' })).status, 200);
  assert.ok(await getLaunch(db, 'beta-tool'));
  assert.deepEqual(audit(), ['launch.hide beta-tool', 'launch.unhide beta-tool']);
});

test('the Launch Week board shows the week, its launches with ranks and hidden flags, and the next weeks', async () => {
  await call('site/hide', { slug: 'beta-tool', reason: 'Spam check pending' });
  const r = await call('week');
  assert.equal(r.status, 200);
  assert.equal(r.json.current.week, 1);
  assert.equal(r.json.current.open, true);
  assert.deepEqual(r.json.current.launches.map(l => [l.slug, l.hidden]).sort(), [['alpha-tool', false], ['beta-tool', true]]);
  assert.ok(Array.isArray(r.json.weeks) && r.json.weeks.length > 0 && 'submissions' in r.json.weeks[0]);
});

test('a submission\'s draft entry never carries the maker\'s email, and lists what is still missing', async () => {
  db.prepare(`INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level, week_date)
    VALUES ('Cool Tool', 'https://github.com/acme/cool-tool', 'Ada', 'ada@example.com', 'biz', 'MIT', '100 a day', 'no', 'selfhost', 'none', '2027-01-11')`).run();
  const r = await call('submissions/1/draft');
  assert.equal(r.status, 200);
  assert.equal(r.json.entry.slug, 'cool-tool');
  assert.equal(r.json.entry.repo_url, 'https://github.com/acme/cool-tool');
  assert.ok(!JSON.stringify(r.json).includes('ada@example.com'));
  assert.ok(r.json.todo.some(t => /lastChecked/.test(t)), 'facts must still be checked against the docs');
  assert.equal((await call('submissions/x/draft')).status, 400);
  assert.equal((await call('submissions/99/draft')).status, 404);
});

test('the announcement bar is built with textContent only, so a message can never become markup', () => {
  const nav = readFileSync(new URL('../public/assets/nav.js', import.meta.url), 'utf8');
  const start = nav.indexOf("fetch('/api/site'") > 0 ? nav.lastIndexOf('(() => {', nav.indexOf("fetch('/api/site'")) : -1;
  assert.ok(start > 0);
  const block = nav.slice(start, nav.indexOf('})();', start));
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(block));
});

test('Today lists what needs the founder: new submissions, help, feedback, GitHub issues and pull requests, a failed deploy, paused forms', async () => {
  db.prepare(`INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level) VALUES ('T', 'https://t.example', 'M', 'm@example.com', 'biz', 'MIT', 'x', 'no', 'selfhost', 'none')`).run();
  db.prepare("INSERT INTO help_messages (page, email, message) VALUES ('/makers/', 'a@example.com', 'How do I add my badge?')").run();
  const day = ms => new Date(ms).toISOString().slice(0, 10);
  for (const [slug, d, src] of [['a', day(NOW), 'example.com'], ['a', day(NOW), 'docs.example.com'], ['b', day(NOW), 'github'], ['c', day(NOW - 40 * 864e5), 'old.example']])
    db.prepare("INSERT INTO share_counts (slug, day, kind, source, count) VALUES (?, ?, 'badge', ?, 1)").bind(slug, d, src).run();
  await call('site/switch', { key: 'submissions', on: false });
  const gh = async url => new Response(JSON.stringify(url.includes('/search/issues')
    ? { items: [{ title: 'Who links to OpenOrbia: 3 of 74 launch sites link back', html_url: 'https://github.com/x/373', updated_at: '2026-12-24T22:10:00Z' }] }
    : url.includes('/issues')
    ? [{ number: 471, title: 'Admin not behind Access', html_url: 'https://github.com/x/471', created_at: 'x' }, { number: 474, title: 'Admin board', html_url: 'https://github.com/x/474', created_at: 'x', pull_request: {} }]
    : url.includes('/actions/') ? { workflow_runs: [{ status: 'completed', conclusion: 'failure', html_url: 'https://github.com/x/run', updated_at: 'x', display_title: 'Deploy' }] }
    : { keys: [jwk] }), { headers: { 'content-type': 'application/json' } });
  const headers = new Headers({ 'Cf-Access-Jwt-Assertion': await token() });
  const res = await handleAdmin({ request: new Request('https://www.openorbia.com/api/admin/today', { headers }), env, now: NOW, fetcher: gh });
  const d = await res.json();
  assert.equal(res.status, 200, JSON.stringify(d));
  const labels = d.todo.map(t => t.label).join(' | ');
  for (const want of ['new tool submissions', 'Need help?', 'GitHub issue #471', 'Pull request #474', 'last deploy did not succeed', 'paused on the site: submissions']) assert.ok(labels.includes(want), want);
  assert.equal(d.week.week, 1);
  assert.deepEqual(d.backlinks, { linking: 3, checked: 74, url: 'https://github.com/x/373', at: '2026-12-24T22:10:00Z' });
  assert.deepEqual(d.submissions, { d7: 1, d30: 1, picked7: 0, per_day_7: 0.1, per_day_30: 0 }, 'the one new submission (no week picked)');
  assert.equal(d.badge_sites, 1); // one launch's live badge on a website; the README (github) and the 40-day-old row don't count
});

test('Today warns when one of the next Launch Weeks has 5 or fewer spots left, and stays quiet when a week is full or roomy', async () => {
  const { nearlyFullWeeks, SOON_WEEKS } = await import('../lib/admin-api.js');
  const w = (week, left) => ({ week, label: `W${week}`, left, date: 'x', taken: 25 - left, full: left === 0 });
  assert.deepEqual(nearlyFullWeeks([w(8, 0), w(9, 3), w(10, 10), w(11, 5), w(12, 1)]), [{ week: 9, label: 'W9', left: 3 }, { week: 11, label: 'W11', left: 5 }]);
  assert.equal(SOON_WEEKS, 4);
  assert.deepEqual(nearlyFullWeeks([w(8, 25), w(9, 6)]), []);
  assert.deepEqual(nearlyFullWeeks([]), []);
});

test('Today flags a confirmed submission missing from the next lineups, and one counted twice', async () => {
  const { lineupGaps, siteKey } = await import('../lib/admin-api.js');
  assert.equal(siteKey('https://www.Example.com/tool?x=1'), 'example.com');
  assert.equal(siteKey('https://github.com/Owner/Repo.git'), 'github.com/owner/repo');
  assert.equal(siteKey('not a url'), '');
  const now = Date.parse('2026-12-29T15:00:00Z');
  const launches = [{ website_url: 'https://www.in-lineup.app/', repo_url: '' }, { website_url: 'https://github.com/a/b', repo_url: 'https://github.com/a/b' }];
  const sub = (id, url, week_date, status = 'confirmed') => ({ id, tool_name: `T${id}`, url, week_date, status });
  const g = lineupGaps([
    sub(1, 'https://missing.dev', '2027-01-18'),          // confirmed, not in the file: missing
    sub(2, 'https://in-lineup.app/pricing', '2027-01-11'), // in the file by hostname: twice
    sub(3, 'https://github.com/A/B', '2027-01-04'),        // in the file by owner/repo: twice
    sub(4, 'https://later.dev', '2027-02-15'),             // more than 3 weeks ahead: not yet
    sub(5, 'https://past.dev', '2026-12-21'),              // past week
    sub(6, 'https://new.dev', '2027-01-18', 'new'),        // not confirmed
  ], launches, now);
  assert.deepEqual(g.missing, [{ id: 1, tool: 'T1', week: 9 }]);
  assert.deepEqual(g.twice.map(x => x.id), [2, 3]);
});

test('submission pace: daily averages over 7 and 30 days, and how many picked a Launch Week', async () => {
  const { submissionPace } = await import('../lib/admin-api.js');
  const fresh = createDb();
  const at = d => new Date(NOW - d * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  for (const [d, w] of [[0.5, '2027-01-18'], [1, '2027-01-18'], [2, ''], [6.9, '2027-02-08'], [10, ''], [29, ''], [31, '']])
    await fresh.prepare(`INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level, created_at, week_date) VALUES ('T', 'https://t.example', 'M', 'm@example.com', '', 'MIT', 'x', 'no', '', 'none', ?, ?)`).bind(at(d), w).run();
  assert.deepEqual(await submissionPace(fresh, NOW), { d7: 4, d30: 6, picked7: 3, per_day_7: 0.6, per_day_30: 0.2 });
  assert.equal(await submissionPace({ prepare: () => { throw new Error('no table'); } }, NOW), null);
});
