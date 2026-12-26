// Cloudflare Pages Function: GET /api/ai-freedom-index.csv : the AI Freedom Index data as CSV (see lib/freedom-index.js)
import { freedomCsvResponse } from '../../lib/freedom-index.js';

export const onRequestGet = () => freedomCsvResponse();
export const onRequestHead = () => freedomCsvResponse();
