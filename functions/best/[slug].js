// Cloudflare Pages Function: GET /best/<slug>/ (see lib/best.js)

import { bestResponse } from '../../lib/best.js';

export const onRequestGet = ctx => bestResponse(ctx);
export const onRequestHead = ctx => bestResponse(ctx);
