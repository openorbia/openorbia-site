// Cloudflare Pages Function: GET /research/stat/<id>.svg (see lib/research-stats.js)
import { statResponse } from '../../../lib/research-stats.js';

export const onRequestGet = ctx => statResponse(ctx);
export const onRequestHead = ctx => statResponse(ctx);
