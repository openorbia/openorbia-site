// Cloudflare Pages Function: GET /launches/week-<n>/results/ : the final ranks of a launch week (see lib/results.js; a closed week's
// page is cached, lib/final-cache.js)

import { resultsResponse } from '../../../lib/results.js';

const handle = ctx => resultsResponse({ env: ctx.env, params: ctx.params, host: new URL(ctx.request.url).host, waitUntil: p => ctx.waitUntil(p) });
export const onRequestGet = handle;
export const onRequestHead = handle;
