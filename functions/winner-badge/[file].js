// Cloudflare Pages Function: GET /winner-badge/<slug>.svg (see lib/winners.js)

import { winnerBadgeResponse } from '../../lib/winners.js';

export const onRequestGet = ctx => winnerBadgeResponse(ctx);
export const onRequestHead = ctx => winnerBadgeResponse(ctx);
