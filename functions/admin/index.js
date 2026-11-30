// Cloudflare Pages Function: GET /admin/ (the admin dashboard; see lib/admin-page.js). Authorized on the server.

import { adminPageResponse } from '../../lib/admin-page.js';

export const onRequestGet = ctx => adminPageResponse(ctx);
export const onRequestHead = ctx => adminPageResponse(ctx);
