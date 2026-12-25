// Cloudflare Pages Function: GET /tool/<slug>/claim/, a maker claims their tool's listing (see lib/claim.js)

import { claimPageResponse } from '../../../../lib/claim.js';

export const onRequestGet = ctx => claimPageResponse(ctx);
export const onRequestHead = ctx => claimPageResponse(ctx);
