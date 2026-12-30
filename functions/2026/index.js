// Cloudflare Pages Function: GET /2026/ : OpenOrbia's 2026 in review (lib/year-review.js)
import { reviewResponse } from '../../lib/year-review.js';

const handle = ctx => reviewResponse({ env: ctx.env, host: new URL(ctx.request.url).host, waitUntil: p => ctx.waitUntil(p) });
export const onRequestGet = handle;
export const onRequestHead = handle;
