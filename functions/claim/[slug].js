// Cloudflare Pages Function: GET /claim/<slug>/, a maker claims their tool's listing (see lib/claim.js)

import { claimPageResponse } from '../../lib/claim.js';

export const onRequestGet = ctx => claimPageResponse(ctx);
export const onRequestHead = ctx => claimPageResponse(ctx);
