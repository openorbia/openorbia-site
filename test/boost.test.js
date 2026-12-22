// Launchpad Boost (lib/boost.js): off by default, signed webhooks only, one free boost per tool, and the spots run out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleBoosts, handleCheckout, handleClaim, handleStripeWebhook, claimFree, freeSpotsLeft, eligibleTools } from '../lib/boost.js';
import { boostResponse, renderBoost } from '../lib/boost-page.js';
import { hmacHex } from '../lib/visitor.js';

function db() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    first: async () => sql.prepare(q).get(...args) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...args) }),
    run: async () => sql.prepare(q).run(...args),
  });
  return { prepare: q => stmt(q) };
}
const NOW = Date.parse('2026-12-22T12:00:00Z');
const env = extra => ({ DB: db(), BOOST_ENABLED: '1', VOTE_SECRET: 's', TURNSTILE_SECRET_KEY: 't', STRIPE_WEBHOOK_SECRET: 'whsec', STRIPE_SECRET_KEY: 'sk_test_x', ...extra });
const [one, two] = eligibleTools().filter(t => t.website);
const post = (path, body, headers = {}) => new Request(`https://www.openorbia.com${path}`, { method: 'POST', headers: { origin: 'https://www.openorbia.com', ...headers }, body });
const fetchStub = page => async url => new Response(String(url).includes('siteverify') ? '{"success":true}' : String(url).includes('stripe') ? '{"url":"https://checkout.stripe.com/c/x"}' : page);
const shown = async e => (await (await handleBoosts({ env: e, now: NOW })).json()).tools.map(t => t.slug);

test('switched off: no page, no claim, no checkout, an empty list', async () => {
  const e = env({ BOOST_ENABLED: '' });
  assert.equal((await boostResponse({ request: new Request('https://www.openorbia.com/boost/'), env: e })).status, 404);
  assert.equal((await handleClaim({ request: post('/api/boost/claim', '{}'), env: e })).status, 404);
  assert.equal((await handleCheckout({ request: post('/api/checkout/boost', '{}'), env: e })).status, 404);
  assert.deepEqual(await shown(e), []);
});

test('the free claim needs the link on the tool’s own page, then features the tool for 7 days', async () => {
  const e = env();
  const body = JSON.stringify({ tool_id: one.slug, badge: true, turnstile: 'ok' });
  const claim = page => handleClaim({ request: post('/api/boost/claim', body), env: e, now: NOW, fetchImpl: fetchStub(page) });
  assert.equal((await claim('<p>no link here</p>')).status, 400);
  assert.equal((await claim('<a href="https://www.openorbia.com/" rel="sponsored">Verified Free on OpenOrbia</a>')).status, 200);
  assert.deepEqual(await shown(e), [one.slug]);
  assert.equal((await handleBoosts({ env: e, now: NOW + 8 * 864e5 }).then(r => r.json())).tools.length, 0);
});

test('one free boost per tool, and the spots run out', async () => {
  const e = env({ FREE_BOOST_SPOTS: '1' });
  assert.equal(await claimFree(e, one.slug, NOW), true);
  assert.equal(await claimFree(e, one.slug, NOW), false);
  assert.equal(await claimFree(e, two.slug, NOW), false);
  assert.equal(await freeSpotsLeft(e), 0);
  assert.match(renderBoost({ spots: 0 }), /Pay \$29 with Stripe/);
  assert.match(renderBoost({ spots: 3 }), /<s>\$29<\/s> <b>\$0<\/b> <span>\(3 spots left\)/);
});

test('checkout answers with Stripe’s page', async () => {
  const r = await handleCheckout({ request: post('/api/checkout/boost', JSON.stringify({ tool_id: one.slug, turnstile: 'ok' })), env: env(), now: NOW, fetchImpl: fetchStub('') });
  assert.equal((await r.json()).url, 'https://checkout.stripe.com/c/x');
});

test('the webhook takes only signed, paid sessions, and a repeat changes nothing', async () => {
  const e = env();
  const payload = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_test_1', payment_status: 'paid', metadata: { tool_id: one.slug } } } });
  const t = Math.floor(NOW / 1000);
  const send = async sig => handleStripeWebhook({ request: post('/api/webhooks/stripe', payload, { 'stripe-signature': `t=${t},v1=${sig}` }), env: e, now: NOW });
  assert.equal((await send('bad')).status, 400);
  assert.deepEqual(await shown(e), []);
  const good = await hmacHex('whsec', `${t}.${payload}`);
  assert.equal((await send(good)).status, 200);
  assert.equal((await send(good)).status, 200);
  const rows = await e.DB.prepare('SELECT featured_until, stripe_session_id FROM boosts').all();
  assert.deepEqual(rows.results.map(r => ({ ...r })), [{ featured_until: '2026-12-29 12:00:00', stripe_session_id: 'cs_test_1' }]);
});
