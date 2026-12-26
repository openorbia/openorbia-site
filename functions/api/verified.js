// Cloudflare Pages Function: GET /api/verified, the tools whose maker is verified (lib/claim.js), for the static tool pages

import { verifiedResponse } from '../../lib/claim.js';

export const onRequestGet = ctx => verifiedResponse(ctx);
