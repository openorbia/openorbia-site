// Cloudflare Pages Function: GET /alternatives/<slug>/ (see lib/alternatives.js)

import { alternativeResponse } from '../../lib/alternatives.js';

export const onRequestGet = ctx => alternativeResponse(ctx);
export const onRequestHead = ctx => alternativeResponse(ctx);
