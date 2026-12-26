// Cloudflare Pages Function: GET /research/chart/<id>.svg (see lib/research.js)
import { chartResponse } from '../../../lib/research.js';

export const onRequestGet = ctx => chartResponse(ctx);
export const onRequestHead = ctx => chartResponse(ctx);
