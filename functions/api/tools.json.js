// Cloudflare Pages Function: GET /api/tools.json : the Launch List as read-only JSON (see lib/tools-api.js, documented at /developers/)

import { toolsApiResponse } from '../../lib/tools-api.js';

export const onRequestGet = () => toolsApiResponse();
export const onRequestHead = () => toolsApiResponse();
