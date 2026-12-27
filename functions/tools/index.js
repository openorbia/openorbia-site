// Cloudflare Pages Function: GET /tools/, every tool on one search-first page (see lib/tools-page.js). A search with no exact match is
// counted after the page is sent (lib/search-misses.js), through waitUntil.

import { toolsPageResponse } from '../../lib/tools-page.js';

const handle = ctx => toolsPageResponse({ request: ctx.request, env: ctx.env, waitUntil: p => ctx.waitUntil(p) });
export const onRequestGet = handle;
export const onRequestHead = handle;
