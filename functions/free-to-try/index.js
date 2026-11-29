// Cloudflare Pages Function: GET /free-to-try/ (see lib/free-to-try.js)

import { freeToTryResponse } from '../../lib/free-to-try.js';

export const onRequestGet = () => freeToTryResponse();
export const onRequestHead = () => freeToTryResponse();
