// Cloudflare Pages Function: GET /finder/<goal>/, a ready-made AI Finder goal (see lib/finder.js)

import { finderResponse } from '../../lib/finder.js';

const key = ctx => String(ctx.params?.goal ?? '').replace(/\/+$/, '');
export const onRequestGet = ctx => finderResponse(key(ctx));
export const onRequestHead = ctx => finderResponse(key(ctx));
