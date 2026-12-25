// Cloudflare Pages Function: GET /state-of-free-ai/<chart>.svg, the report's chart images (see lib/state-of-free-ai.js)
import { chartResponse } from '../../lib/state-of-free-ai.js';

export const onRequestGet = ctx => chartResponse(ctx);
export const onRequestHead = ctx => chartResponse(ctx);
