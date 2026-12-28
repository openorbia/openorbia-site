// Cloudflare Pages Function: GET /submit/status/?t=<token>, a maker's private submission status page (see lib/submit-status.js)

import { statusResponse, updatesPost } from '../../../lib/submit-status.js';

export const onRequestGet = ctx => statusResponse(ctx);
export const onRequestHead = ctx => statusResponse(ctx);
// POST: the maker turns launch emails on or off (lib/maker-updates.js)
export const onRequestPost = ctx => updatesPost(ctx);
