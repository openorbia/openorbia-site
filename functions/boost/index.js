// Cloudflare Pages Function: GET /boost/ (see lib/boost-page.js)

import { boostResponse } from '../../lib/boost-page.js';

export const onRequestGet = ctx => boostResponse(ctx);
export const onRequestHead = ctx => boostResponse(ctx);
