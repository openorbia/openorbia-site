// "Need help?" on maker pages (lib/help-bubble.js): instant answers and an "Ask us" box that reaches a person, never a chatbot.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { helpOn, helpBubble, helpAnswers, handleHelp, checkHelp, HELP_SITE_KEY, REPLY_TIME } from '../lib/help-bubble.js';
import { layout } from '../lib/layout.js';
import { handleAdmin } from '../lib/admin-api.js';
import { SITEVERIFY_URL } from '../lib/turnstile.js';
import { BREVO_URL } from '../lib/email.js';
import { CONTACT_EMAIL } from '../lib/footer.js';
import { createDb } from './helpers/d1.js';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const stub = () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === SITEVERIFY_URL) return new Response(JSON.stringify({ success: new URLSearchParams(init.body).get('response') === 'good' }));
    return new Response('{}', { status: 201 });
  };
  return { fetchImpl, calls };
};
const post = body => new Request('https://www.openorbia.com/api/help', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: 'https://www.openorbia.com', 'cf-connecting-ip': '1.2.3.4', 'user-agent': 'UA' } });
const env = db => ({ DB: db, VOTE_SECRET: 'test-secret', TURNSTILE_SECRET_KEY: 'ts', BREVO_API_KEY: 'k' });

test('the bubble is on the maker pages only', () => {
  for (const p of ['/submit/', '/submit/status/', '/makers/', '/launches/', '/launch/dify/kit/', '/tool/n8n/claim/', '/claim/n8n/']) assert.ok(helpOn(p), p);
  for (const p of ['/', '/tools/', '/tool/n8n/', '/launch/dify/', '/faq/', '/admin/']) assert.ok(!helpOn(p), p);
  const page = path => layout({ title: 't', description: 'd', path, body: '<p>x</p>' });
  assert.ok(page('/submit/').includes('id="hb-btn"'));
  assert.ok(!page('/tools/').includes('id="hb-btn"'));
});

test('no third-party script, no inline script, and the spam check waits until a question is typed', () => {
  const html = helpBubble();
  const lower = html.toLowerCase();
  assert.equal(lower.split('<script').length, lower.split('<script src="/assets/').length);
  assert.ok(!/src="https?:/.test(html), 'nothing loaded from another site');
  assert.ok(html.includes('<div data-check-later hidden><div class="cf-turnstile"'));
  assert.ok(html.includes('href="/faq/"'), 'without JavaScript the button opens the FAQ');
  assert.ok(html.includes(REPLY_TIME) && /usually replies within a day/.test(REPLY_TIME));
  assert.ok(readFileSync('public/index.html', 'utf8').includes(`data-sitekey="${HELP_SITE_KEY}"`), 'same public site key as the homepage');
  for (const [q, a] of helpAnswers()) {
    assert.ok(q.endsWith('?') && a.length, q);
    for (const p of a) if (Array.isArray(p)) assert.match(p[1], /^(\/|mailto:)/, `${q}: links stay on OpenOrbia`);
  }
});

test('a question is saved, emailed to our inbox with Reply going to the maker, and listed in Admin', async () => {
  const db = createDb();
  const { fetchImpl, calls } = stub();
  const res = await handleHelp({ request: post({ message: 'When does week 9 open?', email: 'Maker@Example.com', page: '/submit/', turnstile: 'good' }), env: env(db), now: NOW, fetchImpl });
  const out = await res.json();
  assert.equal(res.status, 200, JSON.stringify(out));
  assert.ok(out.message.includes('maker@example.com'));
  assert.deepEqual({ ...db.rows('SELECT page, email, message, status FROM help_messages')[0] }, { page: '/submit/', email: 'maker@example.com', message: 'When does week 9 open?', status: 'new' });
  const mail = JSON.parse(calls.find(c => c.url === BREVO_URL).init.body);
  assert.deepEqual(mail.to, [{ email: CONTACT_EMAIL }]);
  assert.deepEqual(mail.replyTo, { email: 'maker@example.com' });

  const call = (path, body) => handleAdmin({ request: new Request(`http://localhost:8788/api/admin/${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:8788' }, body: JSON.stringify(body) } : {}), env: { DB: db, ADMIN_EMAILS: 'admin@example.com', ADMIN_DEV_EMAIL: 'admin@example.com', VOTE_SECRET: 'test-secret-0123456789abcdef' }, now: NOW });
  const list = await (await call('help')).json();
  assert.equal(list.messages[0].message, 'When does week 9 open?');
  assert.equal((await call('help/update', { id: list.messages[0].id, status: 'answered' })).status, 200);
  assert.equal(db.rows('SELECT status FROM help_messages')[0].status, 'answered');
});

test('bad input, failed spam check, other sites, bots and a missing table', async () => {
  const db = createDb();
  const { fetchImpl, calls } = stub();
  assert.equal(checkHelp({ message: 'hi there', email: 'nope' }).error, 'email');
  assert.equal(checkHelp({ message: '', email: 'a@b.co' }).error, 'message');
  assert.equal(checkHelp({ message: 'hello', email: 'a@b.co', page: 'https://evil.example/' }).value.page, '');
  assert.equal((await handleHelp({ request: post({ message: 'hello', email: 'a@b.co', turnstile: 'bad' }), env: env(db), now: NOW, fetchImpl })).status, 400);
  const bot = await handleHelp({ request: post({ message: 'hello', email: 'a@b.co', company: 'Spam Inc', turnstile: 'good' }), env: env(db), now: NOW, fetchImpl });
  assert.equal(bot.status, 200);
  assert.equal(db.rows('SELECT COUNT(*) AS n FROM help_messages')[0].n, 0);
  const foreign = new Request('https://www.openorbia.com/api/help', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', origin: 'https://evil.example' } });
  assert.equal((await handleHelp({ request: foreign, env: env(db), now: NOW, fetchImpl })).status, 403);
  db.sql('DROP TABLE help_messages');
  const res = await handleHelp({ request: post({ message: 'hello', email: 'a@b.co', turnstile: 'good' }), env: env(db), now: NOW, fetchImpl });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, 'not_ready');
  assert.ok(!calls.some(c => c.url === BREVO_URL), 'no email for anything not saved');
});
