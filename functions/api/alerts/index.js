// Cloudflare Pages Function: POST /api/alerts (sign up for a tool's price-change alerts). Needs DB, VOTE_SECRET and
// TURNSTILE_SECRET_KEY; the logic is in lib/tool-alerts.js.
import { handleAlertSignup } from '../../../lib/tool-alerts.js';

export const onRequestPost = ctx => handleAlertSignup({ request: ctx.request, env: ctx.env, waitUntil: ctx.waitUntil && ctx.waitUntil.bind(ctx) });

export const onRequest = () =>
  new Response(JSON.stringify({ ok: false, code: 'method_not_allowed', error: 'Use POST.' }), {
    status: 405,
    headers: { allow: 'POST', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
