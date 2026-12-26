// Cloudflare Pages Function: GET /observatory/ (see lib/observatory.js)
import { observatoryResponse } from '../../lib/observatory.js';

export const onRequestGet = () => observatoryResponse();
export const onRequestHead = () => observatoryResponse();
