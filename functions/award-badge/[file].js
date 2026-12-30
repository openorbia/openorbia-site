// Cloudflare Pages Function: GET /award-badge/<slug>.svg (see lib/awards.js)

import { awardBadgeResponse } from '../../lib/awards.js';

export const onRequestGet = ctx => awardBadgeResponse(ctx);
export const onRequestHead = ctx => awardBadgeResponse(ctx);
