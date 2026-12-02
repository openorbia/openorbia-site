// Cloudflare Pages Function: GET /tools/, every tool on one search-first page (see lib/tools-page.js)

import { toolsPageResponse } from '../../lib/tools-page.js';

export const onRequestGet = ctx => toolsPageResponse(ctx);
export const onRequestHead = ctx => toolsPageResponse(ctx);
