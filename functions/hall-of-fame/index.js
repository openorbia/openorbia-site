// Cloudflare Pages Function: GET /hall-of-fame/ (see lib/winners.js)

import { hallOfFameResponse } from '../../lib/winners.js';

export const onRequestGet = ctx => hallOfFameResponse(ctx);
export const onRequestHead = ctx => hallOfFameResponse(ctx);
