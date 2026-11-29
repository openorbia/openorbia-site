// Cloudflare Pages Function: GET /api/winners : the #1 launch per category of the latest closed Launch Week (see lib/home-winners.js)

import { winnersApiResponse } from '../../lib/home-winners.js';

export const onRequestGet = ctx => winnersApiResponse(ctx);
