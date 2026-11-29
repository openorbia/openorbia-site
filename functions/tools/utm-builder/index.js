// Cloudflare Pages Function: GET /tools/utm-builder/ (see lib/utm-builder.js). The page builds links in the browser; nothing is fetched.

import { utmBuilderResponse } from '../../../lib/utm-builder.js';

export const onRequestGet = () => utmBuilderResponse();
export const onRequestHead = () => utmBuilderResponse();
