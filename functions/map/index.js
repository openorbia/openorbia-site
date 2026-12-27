// Cloudflare Pages Function: /map/ (and /map) -> a permanent redirect to /tools/. The orbit map of every tool was retired on
// 2026-12-27 (the founder's call): search and the filters on /tools/ find a tool faster. Redirected rather than removed, so old
// links and search results still land somewhere useful. A Function and not public/_redirects, as for /launch-list/
// (functions/launch-list/index.js explains why).

export function mapRedirect(request) {
  const { search } = new URL(request.url);
  return new Response(null, { status: 301, headers: { location: `/tools/${search}`, 'cache-control': 'public, max-age=86400' } });
}

export const onRequest = ({ request }) => mapRedirect(request);
