// Launchpad Boost: a 7-day spotlight row on the homepage, labeled Promoted. $29 through Stripe Checkout, or free for the first makers
// (the 1-month anniversary). It never changes the Launch List, rankings, votes or Verified Free.
//
// OFF unless BOOST_ENABLED = "1": every endpoint and page below answers 404 (GET /api/boosts answers an empty list), so nothing changes
// on the site until the founder switches it on. Only tools already listed, and fit for the homepage (canFeature), can be boosted.
// Environment: BOOST_ENABLED, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, FREE_BOOST_SPOTS (default 25).

import { requestIsOurs } from './origin.js';
import { rateLimit } from './ratelimit.js';
import { visitor, hmacHex } from './visitor.js';
import { verifyTurnstile } from './turnstile.js';
import { sendBoostNotice } from './email.js';
import { CONTACT_EMAIL } from './footer.js';
import { TOOLS, toolBySlug, canFeature, toolHref } from '../public/assets/tools.js';
import { verifiedFree } from './verified-free.js';

export const BOOST_DAYS = 7;
export const PRICE_CENTS = 2900;
export const DEFAULT_FREE_SPOTS = 25;
const SIGNATURE_TOLERANCE = 300;
const LIMIT = { max: 6, windowSeconds: 3600 };

export const boostEnabled = env => !!env && env.BOOST_ENABLED === '1';
export const eligibleTool = slug => { const t = typeof slug === 'string' ? toolBySlug(slug) : null; return t && canFeature(t) ? t : null; };
export const eligibleTools = () => TOOLS.filter(canFeature).sort((a, b) => a.name.localeCompare(b.name));

const freeTotal = env => { const n = Number.parseInt(env.FREE_BOOST_SPOTS, 10); return Number.isInteger(n) && n >= 0 ? n : DEFAULT_FREE_SPOTS; };
export async function freeSpotsLeft(env) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM boosts WHERE kind = 'free'").first();
  return Math.max(0, freeTotal(env) - (row?.n ?? 0));
}

// The end of this boost: 7 days after now, or after the tool's running boost, so a second one is added on and not lost
const UNTIL = `datetime(MAX(?2, COALESCE((SELECT unixepoch(MAX(featured_until)) FROM boosts WHERE tool_slug = ?1 AND is_featured = 1), 0)) + ${BOOST_DAYS * 86400}, 'unixepoch')`;

// -> true when this tool got one of the free spots. One statement, so two claims cannot take the last spot; one free boost per tool.
export async function claimFree(env, slug, now) {
  const r = await env.DB.prepare(
    `INSERT INTO boosts (tool_slug, kind, is_featured, featured_until) SELECT ?1, 'free', 1, ${UNTIL} WHERE (SELECT COUNT(*) FROM boosts WHERE kind = 'free') < ?3 ON CONFLICT DO NOTHING RETURNING id`
  ).bind(slug, Math.floor(now / 1000), freeTotal(env)).first();
  return !!r;
}

// Stripe sends an event again until it gets a 2xx, so the session id is unique and a repeat changes nothing
export async function recordPaid(env, slug, sessionId, now) {
  await env.DB.prepare(
    `INSERT INTO boosts (tool_slug, kind, is_featured, featured_until, stripe_session_id) SELECT ?1, 'paid', 1, ${UNTIL}, ?3 WHERE true ON CONFLICT DO NOTHING`
  ).bind(slug, Math.floor(now / 1000), sessionId).run();
}

export async function activeBoosts(env, now) {
  const { results } = await env.DB.prepare(
    "SELECT tool_slug, MAX(featured_until) AS until FROM boosts WHERE is_featured = 1 AND featured_until > datetime(?, 'unixepoch') GROUP BY tool_slug ORDER BY until"
  ).bind(Math.floor(now / 1000)).all();
  return results.map(r => eligibleTool(r.tool_slug)).filter(Boolean).map(t => ({
    slug: t.slug, name: t.name, description: t.description, url: toolHref(t),
    freeTier: t.facts.freeTier || 'Not confirmed', card: t.facts.cardRequired, verified: verifiedFree(t, now).ok,
  }));
}

const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra } });
const fail = (status, error, extra) => json(status, { ok: false, error }, extra);
const notFound = () => fail(404, 'Not found.');

export async function handleBoosts({ env, now = Date.now() }) {
  if (!boostEnabled(env) || !env.DB) return json(200, { tools: [] });
  try { return json(200, { tools: await activeBoosts(env, now), spots: await freeSpotsLeft(env) }); } catch { return json(200, { tools: [] }); }
}

// Shared checks for the two buttons on /boost/ -> { tool } or { response }
async function guard(request, env, now, fetchImpl) {
  if (!boostEnabled(env)) return { response: notFound() };
  if (!requestIsOurs(request)) return { response: fail(403, 'This can only be sent from openorbia.com.') };
  if (!env.DB || !env.VOTE_SECRET || !env.TURNSTILE_SECRET_KEY) return { response: fail(503, 'Boost is not available right now.') };
  const limited = await rateLimit(env.DB, env.VOTE_SECRET, { scope: 'boost', ...LIMIT }, visitor(request), now);
  if (limited) return { response: fail(429, 'Too many tries in the last hour. Please try again later.', { 'retry-after': String(limited.wait) }) };
  let body;
  try { const raw = await request.text(); if (raw.length > 4096) throw new Error(); body = JSON.parse(raw); } catch { return { response: fail(400, 'That request could not be read.') }; }
  const tool = eligibleTool(body?.tool_id);
  if (!tool) return { response: fail(400, 'Choose a listed tool.') };
  const human = await verifyTurnstile({ secret: env.TURNSTILE_SECRET_KEY, token: body.turnstile, fetchImpl });
  if (human !== 'ok') return { response: fail(400, "We couldn't confirm you're human. Please try again.") };
  return { tool, body };
}

export async function handleCheckout({ request, env, now = Date.now(), fetchImpl = fetch }) {
  try {
    const g = await guard(request, env, now, fetchImpl);
    if (g.response) return g.response;
    if (!env.STRIPE_SECRET_KEY) return fail(503, 'Payments are not set up yet.');
    const origin = new URL(request.url).origin;
    const form = new URLSearchParams({
      mode: 'payment',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(PRICE_CENTS),
      'line_items[0][price_data][product_data][name]': `Launchpad Boost: ${g.tool.name} (${BOOST_DAYS} days, labeled Promoted)`,
      'metadata[tool_id]': g.tool.slug,
      success_url: `${origin}/boost/?paid=1`,
      cancel_url: `${origin}/boost/?tool=${g.tool.slug}`,
    });
    const res = await fetchImpl('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(10000),
    });
    const session = res.ok ? await res.json() : null;
    if (!session?.url) { console.error(`Stripe checkout failed: HTTP ${res.status}`); return fail(502, 'The payment page could not be opened. Please try again.'); }
    return json(200, { ok: true, url: session.url });
  } catch { return fail(500, 'Something went wrong on our side. Please try again.'); }
}

// Is there a link to openorbia.com on the tool's own website, or in its GitHub README? The address comes from our own list, never from
// the request. This shows the claim comes from someone who can edit the tool's page, so nobody else can use up the free spots.
const BACKLINK = /(href\s*=\s*["']?|\]\()https:\/\/(www\.)?openorbia\.com\b/i;
export async function hasBacklink(tool, fetchImpl = fetch) {
  const pages = [tool.website, tool.github && `https://raw.githubusercontent.com/${tool.repo}/HEAD/README.md`].filter(Boolean);
  for (const url of pages) {
    try {
      const res = await fetchImpl(url, { headers: { 'user-agent': 'OpenOrbia-badge-check' }, signal: AbortSignal.timeout(8000) });
      if (res.ok && BACKLINK.test((await res.text()).slice(0, 1_000_000))) return true;
    } catch { /* try the next page */ }
  }
  return false;
}

export async function handleClaim({ request, env, waitUntil, now = Date.now(), fetchImpl = fetch }) {
  try {
    const g = await guard(request, env, now, fetchImpl);
    if (g.response) return g.response;
    if (g.body.badge !== true) return fail(400, 'Tick the box to say the badge is on your site.');
    if (await freeSpotsLeft(env) === 0) return json(409, { ok: false, soldOut: true, error: 'The free spots are gone.' });
    if (!await hasBacklink(g.tool, fetchImpl)) return fail(400, `We could not find the OpenOrbia link on ${g.tool.website || 'your GitHub README'}. Add the snippet, publish the page, then try again.`);
    if (!await claimFree(env, g.tool.slug, now)) return fail(409, 'This tool already had its free boost, or the last spot was just taken.');
    const notice = sendBoostNotice({ apiKey: env.BREVO_API_KEY, to: CONTACT_EMAIL, tool: g.tool, kind: 'free', fetchImpl });
    if (typeof waitUntil === 'function') waitUntil(notice); else await notice;
    return json(200, { ok: true, message: `${g.tool.name} is in the spotlight on the homepage for ${BOOST_DAYS} days.` });
  } catch { return fail(500, 'Something went wrong on our side. Please try again.'); }
}

// Stripe's signature scheme: header "t=<unix>,v1=<hex HMAC-SHA256 of '<t>.<body>'>" (https://docs.stripe.com/webhooks#verify-manually)
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export async function validSignature(secret, header, payload, now) {
  const parts = String(header || '').split(',').map(p => p.split('='));
  const t = parts.find(p => p[0] === 't')?.[1];
  if (!t || !/^\d+$/.test(t) || Math.abs(now / 1000 - Number(t)) > SIGNATURE_TOLERANCE) return false;
  const expected = await hmacHex(secret, `${t}.${payload}`);
  return parts.some(([k, v]) => k === 'v1' && v && same(v, expected));
}

export async function handleStripeWebhook({ request, env, waitUntil, now = Date.now(), fetchImpl = fetch }) {
  // Not behind BOOST_ENABLED: money already paid must still be honoured if the offer is switched off meanwhile
  if (!env.STRIPE_WEBHOOK_SECRET || !env.DB) return notFound();
  const payload = await request.text();
  if (!await validSignature(env.STRIPE_WEBHOOK_SECRET, request.headers.get('stripe-signature'), payload, now)) return fail(400, 'Bad signature.');
  let event;
  try { event = JSON.parse(payload); } catch { return fail(400, 'Bad payload.'); }
  const session = event?.data?.object;
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event?.type) || session?.payment_status !== 'paid') return json(200, { ok: true });
  const tool = typeof session.metadata?.tool_id === 'string' ? toolBySlug(session.metadata.tool_id) : null;
  if (!tool || typeof session.id !== 'string') { console.error('Stripe webhook: a paid session names no listed tool'); return json(200, { ok: true }); }
  try { await recordPaid(env, tool.slug, session.id, now); } catch { return fail(500, 'Could not save.'); }   // Stripe retries
  const notice = sendBoostNotice({ apiKey: env.BREVO_API_KEY, to: CONTACT_EMAIL, tool, kind: 'paid', fetchImpl });
  if (typeof waitUntil === 'function') waitUntil(notice); else await notice;
  return json(200, { ok: true });
}
