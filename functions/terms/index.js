// Cloudflare Pages Function: GET /terms/ (see lib/terms.js)

import { termsResponse } from '../../lib/terms.js';

export const onRequestGet = () => termsResponse();
export const onRequestHead = () => termsResponse();
