// Cloudflare Pages Function: GET /hall-of-fame/ (see lib/winners.js; final results are cached, lib/final-cache.js)

import { hallOfFameResponse } from '../../lib/winners.js';

const handle = ctx => hallOfFameResponse({ env: ctx.env, waitUntil: p => ctx.waitUntil(p) });
export const onRequestGet = handle;
export const onRequestHead = handle;
