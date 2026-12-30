// Cloudflare Pages Function: GET /maker-badge/<handle>.svg (see lib/maker-profiles.js)

import { makerBadgeResponse } from '../../lib/maker-profiles.js';

export const onRequestGet = ctx => makerBadgeResponse(ctx);
export const onRequestHead = ctx => makerBadgeResponse(ctx);
