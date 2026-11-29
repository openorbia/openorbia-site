// Cloudflare Pages Function: GET /developers/ (see lib/developers.js)

import { developersResponse } from '../../lib/developers.js';

export const onRequestGet = () => developersResponse();
export const onRequestHead = () => developersResponse();
