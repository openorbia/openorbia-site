// Cloudflare Pages Function: POST /api/claim (a maker claims their tool's listing). Needs DB, VOTE_SECRET and TURNSTILE_SECRET_KEY;
// the logic is in lib/claim.js.

import { handleClaim } from '../../lib/claim.js';

export const onRequestPost = ctx => handleClaim({ request: ctx.request, env: ctx.env });

export const onRequest = () =>
  new Response(JSON.stringify({ ok: false, code: 'method_not_allowed', error: 'Use POST.' }), {
    status: 405,
    headers: { allow: 'POST', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
