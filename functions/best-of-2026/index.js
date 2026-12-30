// Cloudflare Pages Function: GET /best-of-2026/ (see lib/awards.js; cached like the other final results, lib/final-cache.js)

import { awardsResponse } from '../../lib/awards.js';

const handle = ctx => awardsResponse({ env: ctx.env, host: new URL(ctx.request.url).host, waitUntil: p => ctx.waitUntil(p) });
export const onRequestGet = handle;
export const onRequestHead = handle;
