// POST /api/boost/claim: the free anniversary boost (lib/boost.js)
import { handleClaim } from '../../../lib/boost.js';

export const onRequestPost = ctx => handleClaim({ request: ctx.request, env: ctx.env, waitUntil: p => ctx.waitUntil(p) });
