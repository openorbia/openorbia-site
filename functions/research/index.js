// Cloudflare Pages Function: GET /research/ (see lib/research.js)
import { researchResponse } from '../../lib/research.js';

export const onRequestGet = () => researchResponse();
export const onRequestHead = () => researchResponse();
