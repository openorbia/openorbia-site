// Cloudflare Pages Function: GET /trust-badge/<slug>.svg (see lib/trust-badge.js)

import { trustBadgeResponse } from '../../lib/trust-badge.js';

export const onRequestGet = ctx => trustBadgeResponse(ctx);
export const onRequestHead = ctx => trustBadgeResponse(ctx);
