// Cloudflare Pages Function: GET /press/ (see lib/press-page.js)
import { pressResponse } from '../../lib/press-page.js';

export const onRequestGet = () => pressResponse();
export const onRequestHead = () => pressResponse();
