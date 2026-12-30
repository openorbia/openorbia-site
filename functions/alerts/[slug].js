// Cloudflare Pages Function: GET /alerts/<slug>/ : price-change alert signup for one tool (lib/tool-alerts.js)
import { alertPageResponse } from '../../lib/tool-alerts.js';

export const onRequestGet = ctx => alertPageResponse(ctx);
export const onRequestHead = ctx => alertPageResponse(ctx);
