// Cloudflare Pages Function: /api/feedback ("Did this work for you?" on tool pages). POST records an answer (needs DB and VOTE_SECRET);
// GET returns a tool's counts and approved notes. The logic is in lib/feedback.js.

import { handleFeedbackPost, handleFeedbackGet } from '../../lib/feedback.js';
import { whenOn } from '../../lib/site-settings.js';

export const onRequestPost = whenOn('feedback', ctx => handleFeedbackPost({ request: ctx.request, env: ctx.env }));
export const onRequestGet = ctx => handleFeedbackGet({ request: ctx.request, env: ctx.env });

export const onRequest = () =>
  new Response(JSON.stringify({ ok: false, code: 'method_not_allowed', error: 'Use GET or POST.' }), {
    status: 405,
    headers: { allow: 'GET, POST', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
