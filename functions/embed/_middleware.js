// Security headers for every response under /embed/. The same headers as everywhere, except that the three widget pages
// (/embed/biz/, /embed/job/, /embed/sec/) may be framed by other sites (see lib/embed.js, embedHeaders).
export { embedHeaders as onRequest } from '../../lib/embed.js';
