// Security headers for /tools/ (functions/tools/_middleware.js): the site's own, with one addition for "Search by meaning"
// (public/assets/ai-search.js), which runs a small AI model on the visitor's device with WebAssembly. script-src gains
// 'wasm-unsafe-eval' and nothing else; the model and its runtime come from this site, so connect-src stays 'self' (no outside host,
// unlike /try/, whose Whisper model comes from Hugging Face). Everything else on /tools/ is unchanged.

import { CSP, onRequest as securityHeaders } from './security-headers.js';

export const AI_CSP = CSP.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'");

export async function toolsHeaders(ctx) {
  const res = await securityHeaders(ctx);
  if (res.status !== 200) return res;
  const out = new Response(res.body, res);
  out.headers.set('content-security-policy', AI_CSP);
  return out;
}
