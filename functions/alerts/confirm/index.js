// Cloudflare Pages Function: /alerts/confirm/?id=&t= : GET shows a button, POST does it (lib/tool-alerts.js)
import { alertActionResponse } from '../../../lib/tool-alerts.js';

export const onRequestGet = ctx => alertActionResponse({ request: ctx.request, env: ctx.env, action: 'confirm' });
export const onRequestHead = onRequestGet;
export const onRequestPost = onRequestGet;
