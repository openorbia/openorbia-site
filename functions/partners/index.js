// Cloudflare Pages Function: GET /partners/ (see lib/partners.js)
import { partnersResponse } from '../../lib/partners.js';

export const onRequestGet = () => partnersResponse();
export const onRequestHead = () => partnersResponse();
