// Cloudflare Pages Function: GET /embed/<audience>/ : the widget other sites may frame (see lib/embed.js)

import { embedResponse } from '../../lib/embed.js';

export const onRequestGet = ctx => embedResponse(ctx);
export const onRequestHead = ctx => embedResponse(ctx);
