// Cloudflare Pages Function: GET /try/ (see lib/try.js)

import { tryResponse } from '../../lib/try.js';

export const onRequestGet = () => tryResponse();
export const onRequestHead = () => tryResponse();
