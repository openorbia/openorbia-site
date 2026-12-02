// Cloudflare Pages Function: POST /api/lookup {url} (the "paste a link" step on /submit/). Needs DB and VOTE_SECRET for the rate limit;
// the logic and the safety limits are in lib/lookup.js.

import { handleLookup } from '../../lib/lookup.js';

export const onRequestPost = ctx => handleLookup({ request: ctx.request, env: ctx.env });

export const onRequest = () =>
  new Response(JSON.stringify({ ok: false, code: 'method_not_allowed', error: 'Use POST.' }), {
    status: 405,
    headers: { allow: 'POST', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
