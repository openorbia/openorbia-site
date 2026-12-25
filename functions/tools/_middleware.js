// Security headers for every response under /tools/: the site's own, plus WebAssembly for "Search by meaning" (see lib/ai-headers.js)
export { toolsHeaders as onRequest } from '../../lib/ai-headers.js';
