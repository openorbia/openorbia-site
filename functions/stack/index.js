// Cloudflare Pages Function: GET /stack/, "Build my free AI stack" (see lib/stack.js)

import { stackResponse } from '../../lib/stack.js';

export const onRequestGet = () => stackResponse();
export const onRequestHead = () => stackResponse();
