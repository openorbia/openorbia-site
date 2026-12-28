// Cloudflare Pages Function: GET /api/pulse, live upvote counts and "Trending" for the open Launch Week (see lib/pulse.js)

import { pulseResponse } from '../../lib/pulse.js';

export const onRequestGet = ctx => pulseResponse(ctx);
