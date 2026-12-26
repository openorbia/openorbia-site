// Cloudflare Pages Function: GET /api/ai-freedom-index.json : the AI Freedom Index data (see lib/freedom-index.js)
import { freedomJsonResponse } from '../../lib/freedom-index.js';

export const onRequestGet = () => freedomJsonResponse();
export const onRequestHead = () => freedomJsonResponse();
