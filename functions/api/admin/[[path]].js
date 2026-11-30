// Cloudflare Pages Function: every request under /api/admin/ (the admin dashboard's API). One entry point, so every route goes
// through the same server-side authorization first (lib/admin-api.js, lib/admin-auth.js).

import { handleAdmin } from '../../../lib/admin-api.js';

export const onRequest = ctx => handleAdmin(ctx);
