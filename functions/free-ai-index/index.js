// Cloudflare Pages Function: GET /free-ai-index/ (see lib/free-ai-index.js)

import { indexResponse } from '../../lib/free-ai-index.js';

export const onRequestGet = () => indexResponse();
export const onRequestHead = () => indexResponse();
