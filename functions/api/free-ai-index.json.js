// Cloudflare Pages Function: GET /api/free-ai-index.json : the Free AI Index version history (see lib/free-ai-index.js)

import { indexApiResponse } from '../../lib/free-ai-index.js';

export const onRequestGet = () => indexApiResponse();
export const onRequestHead = () => indexApiResponse();
