// Cloudflare Pages Function: GET /submit/status/?t=<token>, a maker's private submission status page (see lib/submit-status.js)

import { statusResponse } from '../../../lib/submit-status.js';

export const onRequestGet = ctx => statusResponse(ctx);
export const onRequestHead = ctx => statusResponse(ctx);
