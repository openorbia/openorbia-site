// Cloudflare Pages Function: GET /ai-freedom-index/ (see lib/freedom-index.js)
import { freedomResponse } from '../../lib/freedom-index.js';

export const onRequestGet = () => freedomResponse();
export const onRequestHead = () => freedomResponse();
