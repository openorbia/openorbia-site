// Cloudflare Pages Function: GET /feeds/launches.xml|json and /feeds/tools.xml|json (see lib/feeds.js), and since 2026-12-01 each
// tool's change alerts, /feeds/changes-<slug>.xml (see lib/change-feed.js)

import { feedResponse } from '../../lib/feeds.js';
import { changesResponse } from '../../lib/change-feed.js';

const handle = ctx => changesResponse(ctx.params?.file) || feedResponse(ctx);
export const onRequestGet = handle;
export const onRequestHead = handle;
