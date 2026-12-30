// Cloudflare Pages Function: GET /maker/<handle>/ : a maker's profile (see lib/maker-profiles.js)

import { makerProfileResponse } from '../../lib/maker-profiles.js';

export const onRequestGet = ctx => makerProfileResponse(ctx);
export const onRequestHead = ctx => makerProfileResponse(ctx);
