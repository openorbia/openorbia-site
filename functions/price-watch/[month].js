// Cloudflare Pages Function: GET /price-watch/<yyyy-mm>/ (see lib/monthly-report.js)
import { monthResponse } from '../../lib/monthly-report.js';

export const onRequestGet = ctx => monthResponse(ctx);
export const onRequestHead = ctx => monthResponse(ctx);
