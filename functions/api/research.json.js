// Cloudflare Pages Function: GET /api/research.json (see lib/research.js)
import { researchJsonResponse } from '../../lib/research.js';

export const onRequestGet = () => researchJsonResponse();
export const onRequestHead = () => researchJsonResponse();
