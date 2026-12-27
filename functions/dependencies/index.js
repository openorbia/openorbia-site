// Cloudflare Pages Function: GET /dependencies/ (see lib/dependencies.js)
import { dependenciesResponse } from '../../lib/dependencies.js';

export const onRequestGet = () => dependenciesResponse();
export const onRequestHead = () => dependenciesResponse();
