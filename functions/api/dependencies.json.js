// Cloudflare Pages Function: GET /api/dependencies.json (see lib/dependencies.js)
import { dependenciesJsonResponse } from '../../lib/dependencies.js';

export const onRequestGet = () => dependenciesJsonResponse();
export const onRequestHead = () => dependenciesJsonResponse();
