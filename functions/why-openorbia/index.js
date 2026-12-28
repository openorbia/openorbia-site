// Cloudflare Pages Function: GET /why-openorbia/ (see lib/why-openorbia.js)
import { whyResponse } from '../../lib/why-openorbia.js';

export const onRequestGet = () => whyResponse();
export const onRequestHead = () => whyResponse();
