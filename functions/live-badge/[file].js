// Cloudflare Pages Function: GET /live-badge/<slug>.svg (see lib/live-badge.js)

import { liveBadgeResponse } from '../../lib/live-badge.js';

export const onRequestGet = ctx => liveBadgeResponse(ctx);
export const onRequestHead = ctx => liveBadgeResponse(ctx);
