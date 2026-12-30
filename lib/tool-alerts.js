// Price-change alerts (founder's request, 2026-12-30): "Email me when this tool's free plan changes". Built on the Price Watch change
// log (lib/price-watch.js, from data/free-ai-index.json), so an alert says exactly what the listing now says and what it said before,
// after a check against the tool's docs. Nothing is guessed.
//
//   /alerts/<slug>/          the signup form for one tool (noindex)
//   POST /api/alerts         saves a pending alert and emails a confirmation link (double opt-in). Needs DB, VOTE_SECRET,
//                            TURNSTILE_SECRET_KEY; the confirmation goes out only when Turnstile passes, so the form can't be used to
//                            email strangers, and only 5 tries an hour per visitor
//   /alerts/confirm/?id=&t=  GET shows a button (mail scanners open links), POST confirms
//   /alerts/stop/?id=&t=     GET shows a button, POST (or a mail app's one-click unsubscribe) deletes the alert
//   POST /api/alerts/run     sends the alerts: for each confirmed alert, one email with the tool's changes since the last one sent.
//                            Switched off until the secret ALERTS_RUN_SECRET is set (Cloudflare and GitHub); the deploy workflow
//                            calls it after each production deploy, because the change log only changes with a deploy
//
// The address is used for these alerts only, never shown, never in a URL (links carry the row id and an HMAC token), and an alert is
// deleted when stopped. Every alert email has the one-click unsubscribe link.

import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { toolBySlug } from '../public/assets/tools.js';
import { priceEvents } from './price-watch.js';
import { requestIsOurs } from './origin.js';
import { rateLimit } from './ratelimit.js';
import { visitor, hmacHex } from './visitor.js';
import { verifyTurnstile } from './turnstile.js';
import { BREVO_URL, SENDER } from './email.js';

const SITE = 'https://www.openorbia.com';
export const ALERT_RATE = { max: 5, windowSeconds: 3600 };
export const RUN_CAP = 40;    // emails per call at most (a Function may make 50 outside requests); the workflow calls again while some are left
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const text = v => (typeof v === 'string' ? v.replace(CONTROL, '').trim() : '');

export const alertToken = async (secret, action, id) => (await hmacHex(secret, `alert:${action}:${id}`)).slice(0, 32);
export const alertLink = async (secret, action, id) => `${SITE}/alerts/${action}/?id=${encodeURIComponent(id)}&t=${await alertToken(secret, action, id)}`;
function sameToken(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---- emails ----

const shell = (title, paras, foot) => `<p style="font:600 18px/26px system-ui,sans-serif">${esc(title)}</p>\n${paras.join('\n')}\n<p style="color:#6b7280;font-size:13px">${foot}</p>`;

export function confirmEmail(tool, confirmUrl) {
  const subject = `Confirm alerts for ${tool.name}`;
  const lines = [`Please confirm you want an email when ${tool.name}'s free plan, card, paid parts or license change on OpenOrbia.`, `Confirm: ${confirmUrl}`, "If you didn't ask for this, ignore this email: nothing happens until you confirm."];
  const html = shell(subject, [`<p>Please confirm you want an email when <b>${esc(tool.name)}</b>'s free plan, card, paid parts or license change on OpenOrbia.</p>`, `<p><a href="${esc(confirmUrl)}" style="display:inline-block;padding:12px 22px;background:#3a5bff;color:#fff;border-radius:10px;text-decoration:none;font-weight:700">Confirm alerts</a></p>`, "<p>If you didn't ask for this, ignore this email: nothing happens until you confirm.</p>"], "You're getting this because this address was entered on openorbia.com.");
  return { subject, text: `${lines.join('\n\n')}\n`, html };
}

export function alertEmail(tool, events, stopUrl) {
  const subject = events.length === 1 ? `${tool.name}: ${events[0].headline}` : `${tool.name}: ${events.length} changes on OpenOrbia`;
  const page = `${SITE}/tool/${tool.slug}/`;
  const item = e => `${e.date}: ${e.headline}${e.from || e.to ? `\n  Before: ${e.from || '(none)'}\n  Now: ${e.to || '(none)'}` : ''}`;
  const textBody = `${tool.name} changed on OpenOrbia after a check against its official docs.\n\n${events.map(item).join('\n\n')}\n\nSee the tool and its sources: ${page}\n\n-- \nYou asked for alerts about ${tool.name}. Stop them: ${stopUrl}\n`;
  const html = shell(`${tool.name} changed on OpenOrbia`, [
    '<p>After a check against its official docs, the listing now says:</p>',
    `<ul>${events.map(e => `<li><b>${esc(e.headline)}</b> (${esc(e.date)})${e.from || e.to ? `<br><span style="color:#6b7280">Before:</span> ${esc(e.from || '(none)')}<br><span style="color:#6b7280">Now:</span> ${esc(e.to || '(none)')}` : ''}</li>`).join('')}</ul>`,
    `<p><a href="${esc(page)}">See ${esc(tool.name)} and its sources</a></p>`,
  ], `You asked for alerts about ${esc(tool.name)} on openorbia.com. <a href="${esc(stopUrl)}">Stop these alerts</a>.`);
  return { subject, text: textBody, html, headers: { 'List-Unsubscribe': `<${stopUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

async function send({ apiKey, to, mail, fetchImpl, what }) {
  if (!apiKey) { console.error(`Alert email skipped (${what}): BREVO_API_KEY is not set`); return false; }
  try {
    const res = await fetchImpl(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: SENDER, to: [{ email: to }], replyTo: { email: SENDER.email }, subject: mail.subject, htmlContent: mail.html, textContent: mail.text, ...(mail.headers ? { headers: mail.headers } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) { console.error(`Alert email failed (${what}): Brevo answered HTTP ${res.status}`); return false; }
    return true;
  } catch (e) {
    console.error(`Alert email failed (${what}): ${e && e.name ? e.name : 'error'}`);   // never the address or the key
    return false;
  }
}

// ---- the signup page ----

const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const page = (title, body, status = 200) => new Response(layout({ title: `${title} | OpenOrbia`, description: 'Price-change alerts for free AI tools on OpenOrbia.', path: '/price-watch/', noindex: true, body }), { status, headers: HTML });

export function renderAlertForm(tool, { siteKey = '' } = {}) {
  const form = siteKey
    ? `<form class="form" id="form" data-kind="alerts" action="/api/alerts" method="post" novalidate>
    <input type="hidden" name="slug" value="${esc(tool.slug)}">
    <div class="ff"><label for="email">Your email<span class="ff-req" aria-hidden="true"> *</span></label><input id="email" name="email" type="email" maxlength="254" required autocomplete="email"><p class="ff-hint">Only for these alerts. Never shown or shared, and every alert has a one-click stop link.</p></div>
    <div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div>
    <div class="cf-turnstile" data-sitekey="${esc(siteKey)}" data-theme="dark"></div><script src="${asset('turnstile.js')}" defer></script>
    <div class="form-actions"><button class="btn pri" type="submit" id="form-btn">Email me when it changes</button></div>
    <p class="form-msg" id="form-msg" role="status" aria-live="polite"></p>
    <noscript><p class="form-msg err">This form needs JavaScript for its spam check. You can follow every change on <a href="/price-watch/">Price Watch</a> or its <a href="/feeds/changes.xml">feed</a> instead.</p></noscript>
  </form>`
    : '<p class="form-msg err">Alerts are not switched on yet. Follow every change on <a href="/price-watch/">Price Watch</a> or its <a href="/feeds/changes.xml">feed</a>.</p>';
  return `<nav class="crumbs" aria-label="Breadcrumb"><a href="/tools/">Tools</a><span aria-hidden="true">/</span><a href="/tool/${esc(tool.slug)}/">${esc(tool.name)}</a><span aria-hidden="true">/</span><span>Alerts</span></nav>
<div class="mk kit"><section class="mk-hero" aria-labelledby="al-h"><span class="badge"><i></i>Price-change alerts</span>
<h1 id="al-h">Know when <em>${esc(tool.name)}</em> changes.</h1>
<p class="mk-note">We email you when ${esc(tool.name)}'s listing changes after a check against its official docs: its free plan, whether it needs a card or a paid service, or its license. You'll see what it said before and what it says now. Free, no account, and you confirm by email first.</p></section>
<section class="mk-sec" aria-label="Sign up">${form}
<p class="mk-note">Every change is also on <a href="/price-watch/">Price Watch</a> and its <a href="/feeds/changes.xml">feed</a>.</p></section></div>
<script src="${asset('launch.js')}" defer></script>
<script src="${asset('forms.js')}" defer></script>`;
}

export function alertPageResponse({ params, env = {} }) {
  const tool = toolBySlug(String(params?.slug ?? '').replace(/\/+$/, ''));
  if (!tool) return page('Tool not found', '<section class="lboard-hero"><h1>That tool <em>is not listed</em>.</h1><p><a href="/tools/">See all tools</a></p></section>', 404);
  return page(`Alerts for ${tool.name}`, renderAlertForm(tool, { siteKey: env.TURNSTILE_SITE_KEY || '' }));
}

// ---- POST /api/alerts ----

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
const fail = (status, code, error, extra) => json(status, { ok: false, code, error }, extra);
const CHECK_INBOX = tool => `Check your inbox: we sent a link to confirm alerts for ${tool.name}. Nothing is sent until you confirm.`;

export async function handleAlertSignup({ request, env, now = Date.now(), fetchImpl = fetch, waitUntil }) {
  if (!requestIsOurs(request)) return fail(403, 'forbidden_origin', 'This form can only be sent from openorbia.com.');
  const secret = env.VOTE_SECRET;
  if (!env.DB || typeof secret !== 'string' || !secret || typeof env.TURNSTILE_SECRET_KEY !== 'string' || !env.TURNSTILE_SECRET_KEY) {
    return fail(503, 'not_configured', 'Alerts are not available right now.');
  }
  try {
    const limited = await rateLimit(env.DB, secret, { scope: 'alerts', ...ALERT_RATE }, visitor(request), now);
    if (limited) return fail(429, 'rate_limited', 'Too many tries from here in the last hour. Please try again later.', { 'retry-after': String(limited.wait) });
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return fail(415, 'unsupported_media_type', 'Send the form as JSON.');
    const raw = await request.text();
    if (raw.length > 4096) return fail(400, 'bad_request', 'That request is too large.');
    let body;
    try { body = JSON.parse(raw); } catch { return fail(400, 'bad_request', 'That request could not be read.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_request', 'That request could not be read.');
    const tool = toolBySlug(text(body.slug));
    if (!tool) return json(400, { ok: false, code: 'invalid', field: 'slug', error: 'That tool is not on OpenOrbia.' });
    if (text(body.company)) return json(200, { ok: true, message: CHECK_INBOX(tool) });   // a bot: pretend
    const email = text(body.email).toLowerCase();
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) return json(400, { ok: false, code: 'invalid', field: 'email', error: 'Please enter a valid email address.' });
    const human = await verifyTurnstile({ secret: env.TURNSTILE_SECRET_KEY, token: body.turnstile, fetchImpl });
    if (human === 'failed' || human === 'no_token') return fail(400, 'turnstile_failed', "We couldn't confirm you're human. Please run the check again and press the button once more.");
    if (human === 'unavailable') return fail(503, 'turnstile_unavailable', "We couldn't reach the verification service. Please try again in a minute.");

    await env.DB.prepare("INSERT OR IGNORE INTO tool_alerts (email, slug, status) VALUES (?, ?, 'pending')").bind(email, tool.slug).run();
    const row = await env.DB.prepare('SELECT id, status FROM tool_alerts WHERE email = ? AND slug = ?').bind(email, tool.slug).first();
    if (row && row.status === 'active') return json(200, { ok: true, message: `You already get alerts for ${tool.name}.` });
    if (row) {
      const task = (async () => send({ apiKey: env.BREVO_API_KEY, to: email, mail: confirmEmail(tool, await alertLink(secret, 'confirm', row.id)), fetchImpl, what: 'confirm' }))();
      if (typeof waitUntil === 'function') waitUntil(task); else await task;
    }
    return json(200, { ok: true, message: CHECK_INBOX(tool) });
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return fail(503, 'not_ready', 'Alerts are being set up. Please try again later.');
    return fail(500, 'server_error', 'Something went wrong on our side. Please try again.');
  }
}

// ---- /alerts/confirm/ and /alerts/stop/ ----

export async function alertActionResponse({ request, env = {}, action }) {
  const url = new URL(request.url);
  const id = Number(url.searchParams.get('id'));
  const t = url.searchParams.get('t') || '';
  const secret = env.VOTE_SECRET;
  const bad = () => page('Link not valid', '<section class="lboard-hero"><h1>This link <em>isn’t valid</em>.</h1><p>It may be incomplete. Copy the whole link from the email, or <a href="/contact/">contact us</a>.</p></section>', 400);
  if (!env.DB || typeof secret !== 'string' || !secret) return page('Unavailable', '<section class="lboard-hero"><h1>Alerts are <em>unavailable</em> right now.</h1></section>', 503);
  if (!Number.isInteger(id) || id <= 0 || !sameToken(t, await alertToken(secret, action, id))) return bad();
  const row = await env.DB.prepare('SELECT id, slug, status FROM tool_alerts WHERE id = ?').bind(id).first().catch(() => null);
  const tool = row && toolBySlug(row.slug);
  const verb = action === 'confirm' ? 'Confirm alerts' : 'Stop alerts';
  if (request.method !== 'POST') {
    if (!row) return page('Done', `<section class="lboard-hero"><h1>${action === 'stop' ? 'These alerts are <em>already stopped</em>.' : 'This alert <em>no longer exists</em>.'}</h1><p><a href="/price-watch/">Price Watch</a></p></section>`);
    return page(verb, `<section class="lboard-hero"><h1>${esc(verb)} for <em>${esc(tool ? tool.name : row.slug)}</em>?</h1>
<form method="post" action="/alerts/${action}/?id=${id}&amp;t=${esc(t)}"><button class="btn pri" type="submit">${esc(verb)}</button></form></section>`);
  }
  if (action === 'confirm') {
    if (!row) return bad();
    await env.DB.prepare("UPDATE tool_alerts SET status = 'active', confirmed_at = datetime('now') WHERE id = ?").bind(id).run();
    return page('Alerts confirmed', `<section class="lboard-hero"><h1>You’re set for <em>${esc(tool ? tool.name : row.slug)}</em>.</h1><p>We’ll email you when its listing changes. Every alert has a stop link.</p><p><a href="/tool/${esc(row.slug)}/">Back to the tool</a></p></section>`);
  }
  await env.DB.prepare('DELETE FROM tool_alerts WHERE id = ?').bind(id).run();
  return page('Alerts stopped', '<section class="lboard-hero"><h1>Alerts <em>stopped</em>.</h1><p>Your address was deleted from these alerts.</p></section>');
}

// ---- POST /api/alerts/run ----

// events for one tool after a date (YYYY-MM-DD), oldest first
export const eventsAfter = (events, slug, after) => events.filter(e => e.slug === slug && e.date > after).sort((a, b) => a.date.localeCompare(b.date));

export async function runAlerts({ request, env, fetchImpl = fetch, events = priceEvents() }) {
  const key = env.ALERTS_RUN_SECRET;
  if (typeof key !== 'string' || key.length < 24) return fail(503, 'off', 'Alerts sending is switched off (ALERTS_RUN_SECRET is not set).');
  if (!sameToken(request.headers.get('authorization') || '', `Bearer ${key}`)) return fail(401, 'unauthorized', 'Not allowed.');
  if (!env.DB || typeof env.VOTE_SECRET !== 'string' || !env.VOTE_SECRET) return fail(503, 'not_configured', 'Not configured.');
  const { results } = await env.DB.prepare("SELECT id, email, slug, last_event, substr(confirmed_at, 1, 10) AS since FROM tool_alerts WHERE status = 'active' ORDER BY id").all();
  let sent = 0, failed = 0, due = 0;
  for (const a of results) {
    const tool = toolBySlug(a.slug);
    const news = tool ? eventsAfter(events, a.slug, a.last_event || a.since || '') : [];
    if (!news.length) continue;
    due++;
    if (sent + failed >= RUN_CAP) continue;
    const ok = await send({ apiKey: env.BREVO_API_KEY, to: a.email, mail: alertEmail(tool, news, await alertLink(env.VOTE_SECRET, 'stop', a.id)), fetchImpl, what: 'alert' });
    if (ok) { sent++; await env.DB.prepare('UPDATE tool_alerts SET last_event = ? WHERE id = ?').bind(news[news.length - 1].date, a.id).run(); } else failed++;
  }
  console.log(`Alerts run: due=${due} sent=${sent} failed=${failed}`);
  return json(200, { ok: true, due, sent, failed, left: Math.max(0, due - sent - failed) });
}
