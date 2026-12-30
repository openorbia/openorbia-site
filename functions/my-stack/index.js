// Cloudflare Pages Function: GET /my-stack/?n=&t= : a shared free AI stack (lib/my-stack.js)
import { myStackResponse } from '../../lib/my-stack.js';

export const onRequestGet = ctx => myStackResponse(ctx);
export const onRequestHead = ctx => myStackResponse(ctx);
