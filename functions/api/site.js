// GET /api/site: the announcement bar and which forms are paused (lib/site-settings.js), for public/assets/nav.js

import { siteResponse } from '../../lib/site-settings.js';

export const onRequestGet = ctx => siteResponse(ctx);
