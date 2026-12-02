// Cloudflare Pages Function: /categories/ (and /categories) -> a permanent redirect to /tools/ (2026-12-02). /tools/ has the same
// category, audience and setup filters as chips, so the two pages did the same job. Works like functions/launch-list/index.js: the
// query string is kept, and a Function rather than public/_redirects, because _redirects rules are not applied to requests served by
// Pages Functions (Pages docs, Configuration > Redirects).

export function categoriesRedirect(request) {
  const { search } = new URL(request.url);
  return new Response(null, { status: 301, headers: { location: `/tools/${search}`, 'cache-control': 'public, max-age=86400' } });
}

export const onRequest = ({ request }) => categoriesRedirect(request);
