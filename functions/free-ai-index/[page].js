// Cloudflare Pages Function: GET /free-ai-index/changes/ and /free-ai-index/YYYY-MM/ (see lib/free-ai-index.js)

import { indexPageResponse } from '../../lib/free-ai-index.js';

export const onRequestGet = ctx => indexPageResponse(ctx);
export const onRequestHead = ctx => indexPageResponse(ctx);
