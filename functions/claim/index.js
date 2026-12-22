// Cloudflare Pages Function: GET /claim/ (see lib/form-pages.js)

import { claimResponse } from '../../lib/form-pages.js';

export const onRequestGet = ctx => claimResponse(ctx.env, ctx.request.url);
export const onRequestHead = ctx => claimResponse(ctx.env, ctx.request.url);
