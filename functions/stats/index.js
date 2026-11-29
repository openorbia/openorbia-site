// Cloudflare Pages Function: GET /stats/ (see lib/stats.js)

import { statsResponse } from '../../lib/stats.js';

export const onRequestGet = ctx => statsResponse(ctx);
export const onRequestHead = ctx => statsResponse(ctx);
