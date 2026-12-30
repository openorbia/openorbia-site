// Cloudflare Pages Function: POST /api/alerts/run (send due price-change alerts). Called by the deploy workflow after production;
// switched off until ALERTS_RUN_SECRET is set. The logic is in lib/tool-alerts.js.
import { runAlerts } from '../../../lib/tool-alerts.js';

export const onRequestPost = ctx => runAlerts({ request: ctx.request, env: ctx.env });

export const onRequest = () =>
  new Response(JSON.stringify({ ok: false, code: 'method_not_allowed', error: 'Use POST.' }), {
    status: 405,
    headers: { allow: 'POST', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
