// Cloudflare Pages Function: GET /verified-free/ (see lib/verified-free.js)

import { verifiedResponse } from '../../lib/verified-free.js';

export const onRequestGet = () => verifiedResponse();
export const onRequestHead = () => verifiedResponse();
