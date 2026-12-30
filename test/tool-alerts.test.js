// Price-change alerts (lib/tool-alerts.js): double opt-in, stop links, and sending only new changes
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SITEVERIFY_URL } from '../lib/turnstile.js';
import { BREVO_URL } from '../lib/email.js';
import { handleAlertSignup, alertActionResponse, runAlerts, alertLink, alertToken, alertPageResponse, alertEmail, eventsAfter, RUN_CAP } from '../lib/tool-alerts.js';
import { renderTool } from '../lib/tool-pages.js';
import { toolBySlug } from '../public/assets/tools.js';
import { createDb } from './helpers/d1.js';

const SECRET = 'test-secret', RUN = 'r'.repeat(32);
const env = db => ({ DB: db, VOTE_SECRET: SECRET, TURNSTILE_SECRET_KEY: 'ts', BREVO_API_KEY: 'k', ALERTS_RUN_SECRET: RUN });
function mail() {
  const sent = [];
  const fetchImpl = async (url, init = {}) => {
    if (String(url) === SITEVERIFY_URL) return new Response(JSON.stringify({ success: new URLSearchParams(init.body).get('response') === 'good' }));
    if (String(url) === BREVO_URL) { sent.push(JSON.parse(init.body)); return new Response('{}', { status: 201 }); }
    return new Response('no', { status: 404 });
  };
  return { fetchImpl, sent };
}
const post = body => new Request('https://www.openorbia.com/api/alerts', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: 'https://www.openorbia.com', 'cf-connecting-ip': '1.2.3.4', 'user-agent': 'UA' } });
const rows = db => db.rows('SELECT * FROM tool_alerts ORDER BY id');
const linkOf = html => html.match(/https:\/\/www\.openorbia\.com\/alerts\/confirm\/\?id=\d+&amp;t=[0-9a-f]+|https:\/\/www\.openorbia\.com\/alerts\/confirm\/\?id=\d+&t=[0-9a-f]+/)[0].replace(/&amp;/g, '&');

test('signing up saves a pending alert and emails a confirmation link; nothing is active until confirmed', async () => {
  const db = createDb(), m = mail();
  const res = await handleAlertSignup({ request: post({ slug: 'n8n', email: 'Me@Example.com', turnstile: 'good' }), env: env(db), fetchImpl: m.fetchImpl });
  assert.equal(res.status, 200);
  assert.match((await res.json()).message, /Check your inbox/);
  assert.deepEqual(rows(db).map(r => [r.email, r.slug, r.status]), [['me@example.com', 'n8n', 'pending']]);
  assert.equal(m.sent.length, 1);
  assert.match(m.sent[0].subject, /Confirm alerts for n8n/i);
  const link = linkOf(m.sent[0].htmlContent);

  // a mail scanner opening the link changes nothing; the button does
  const get = await alertActionResponse({ request: new Request(link), env: env(db), action: 'confirm' });
  assert.equal(get.status, 200);
  assert.equal(rows(db)[0].status, 'pending');
  await alertActionResponse({ request: new Request(link, { method: 'POST' }), env: env(db), action: 'confirm' });
  assert.equal(rows(db)[0].status, 'active');

  // signing up again does not send another email
  const again = await handleAlertSignup({ request: post({ slug: 'n8n', email: 'me@example.com', turnstile: 'good' }), env: env(db), fetchImpl: m.fetchImpl });
  assert.match((await again.json()).message, /already get alerts/);
  assert.equal(m.sent.length, 1);
});

test('no email goes out without a passed spam check, for bots, or for unknown tools', async () => {
  const db = createDb(), m = mail();
  assert.equal((await handleAlertSignup({ request: post({ slug: 'n8n', email: 'a@b.co', turnstile: 'bad' }), env: env(db), fetchImpl: m.fetchImpl })).status, 400);
  assert.equal((await handleAlertSignup({ request: post({ slug: 'n8n', email: 'a@b.co' }), env: env(db), fetchImpl: m.fetchImpl })).status, 400);
  assert.equal((await handleAlertSignup({ request: post({ slug: 'n8n', email: 'a@b.co', company: 'x', turnstile: 'good' }), env: env(db), fetchImpl: m.fetchImpl })).status, 200);
  assert.equal((await handleAlertSignup({ request: post({ slug: 'nope-not-a-tool', email: 'a@b.co', turnstile: 'good' }), env: env(db), fetchImpl: m.fetchImpl })).status, 400);
  assert.equal((await handleAlertSignup({ request: post({ slug: 'n8n', email: 'not-an-email', turnstile: 'good' }), env: env(db), fetchImpl: m.fetchImpl })).status, 400);
  const foreign = new Request('https://www.openorbia.com/api/alerts', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', origin: 'https://evil.example' } });
  assert.equal((await handleAlertSignup({ request: foreign, env: env(db), fetchImpl: m.fetchImpl })).status, 403);
  assert.equal(m.sent.length, 0);
  assert.equal(rows(db).length, 0);
});

test('a link with a wrong token or another row\'s token does nothing; stop deletes the row', async () => {
  const db = createDb();
  db.sql("INSERT INTO tool_alerts (email, slug, status) VALUES ('a@b.co', 'n8n', 'active'), ('c@d.co', 'n8n', 'active')");
  const t2 = await alertToken(SECRET, 'stop', 2);
  assert.equal((await alertActionResponse({ request: new Request(`https://www.openorbia.com/alerts/stop/?id=1&t=${t2}`, { method: 'POST' }), env: env(db), action: 'stop' })).status, 400);
  const confirmTok = await alertToken(SECRET, 'confirm', 1);
  assert.equal((await alertActionResponse({ request: new Request(`https://www.openorbia.com/alerts/stop/?id=1&t=${confirmTok}`, { method: 'POST' }), env: env(db), action: 'stop' })).status, 400, 'a confirm token cannot stop');
  assert.equal(rows(db).length, 2);
  const stop = await alertLink(SECRET, 'stop', 1);
  const res = await alertActionResponse({ request: new Request(stop, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } }), env: env(db), action: 'stop' });
  assert.equal(res.status, 200);
  assert.deepEqual(rows(db).map(r => r.email), ['c@d.co']);
});

test('the run sends each active alert only the changes it has not had, with a one-click stop link, and is locked by a secret', async () => {
  const db = createDb(), m = mail();
  db.sql("INSERT INTO tool_alerts (email, slug, status, confirmed_at) VALUES ('a@b.co', 'n8n', 'active', '2026-12-01 10:00:00'), ('p@q.co', 'n8n', 'pending', NULL), ('x@y.co', 'flowise', 'active', '2026-12-01 10:00:00')");
  const events = [
    { date: '2026-11-20', slug: 'n8n', name: 'n8n', headline: 'Old change', from: 'a', to: 'b' },
    { date: '2026-12-10', slug: 'n8n', name: 'n8n', headline: 'Now needs a card', from: 'No card', to: 'Card required' },
    { date: '2026-12-12', slug: 'n8n', name: 'n8n', headline: 'The catch updated', from: 'x', to: 'y' },
  ];
  const call = (auth = `Bearer ${RUN}`) => runAlerts({ request: new Request('https://www.openorbia.com/api/alerts/run', { method: 'POST', headers: { authorization: auth } }), env: env(db), fetchImpl: m.fetchImpl, events });
  assert.equal((await call('Bearer wrong')).status, 401);
  assert.equal((await runAlerts({ request: new Request('https://x/', { method: 'POST' }), env: { ...env(db), ALERTS_RUN_SECRET: '' }, fetchImpl: m.fetchImpl, events })).status, 503);
  const out = await (await call()).json();
  assert.deepEqual([out.due, out.sent, out.left], [1, 1, 0]);
  assert.equal(m.sent.length, 1);
  assert.equal(m.sent[0].to[0].email, 'a@b.co');
  assert.match(m.sent[0].subject, /n8n: 2 changes/);
  assert.ok(m.sent[0].textContent.includes('Before: No card') && !m.sent[0].textContent.includes('Old change'));
  assert.match(m.sent[0].headers['List-Unsubscribe'], /^<https:\/\/www\.openorbia\.com\/alerts\/stop\/\?id=1&t=[0-9a-f]{32}>$/);
  assert.equal(m.sent[0].headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.equal(rows(db)[0].last_event, '2026-12-12');
  await call();
  assert.equal(m.sent.length, 1, 'nothing new: nothing sent');
  assert.ok(RUN_CAP <= 45);
});

test('the signup page and the tool page link', async () => {
  const page = await (await alertPageResponse({ params: { slug: 'n8n' }, env: { TURNSTILE_SITE_KEY: 'sk' } })).text();
  assert.ok(page.includes('action="/api/alerts"') && page.includes('data-kind="alerts"') && page.includes('noindex'));
  assert.equal((await alertPageResponse({ params: { slug: 'nope-not-a-tool' } })).status, 404);
  assert.ok(renderTool(toolBySlug('n8n')).includes('href="/alerts/n8n/"'));
  assert.deepEqual(eventsAfter([{ slug: 'a', date: '2026-01-02' }, { slug: 'a', date: '2026-01-01' }, { slug: 'b', date: '2026-01-03' }], 'a', '2026-01-01').map(e => e.date), ['2026-01-02']);
  assert.ok(!alertEmail(toolBySlug('n8n'), [{ date: 'd', headline: '<b>x</b>', from: '<i>', to: '' }], 'https://s/').html.includes('<b>x</b>'));
  const wf = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.ok(wf.includes('if [ -z "$ALERTS_RUN_SECRET" ]'), 'the deploy workflow skips sending until the secret is set');
});
