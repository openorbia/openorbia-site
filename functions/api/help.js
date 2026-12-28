// Cloudflare Pages Function: POST /api/help (the "Need help?" bubble on maker pages). Needs DB, VOTE_SECRET and
// TURNSTILE_SECRET_KEY; BREVO_API_KEY sends the note to the contact inbox. The logic is in lib/help-bubble.js.

import { handleHelp } from '../../lib/help-bubble.js';
import { whenOn } from '../../lib/site-settings.js';

export const onRequestPost = whenOn('help', ctx => handleHelp({ request: ctx.request, env: ctx.env, waitUntil: p => ctx.waitUntil(p) }));

export const onRequest = () =>
  new Response(JSON.stringify({ ok: false, code: 'method_not_allowed', error: 'Use POST.' }), {
    status: 405,
    headers: { allow: 'POST', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
