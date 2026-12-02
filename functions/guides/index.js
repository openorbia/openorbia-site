// Cloudflare Pages Function: GET /guides/ (see lib/guides.js)

import { guidesResponse } from '../../lib/guides.js';

export const onRequestGet = () => guidesResponse();
export const onRequestHead = () => guidesResponse();
