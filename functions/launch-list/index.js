// Cloudflare Pages Function: /launch-list/ (and /launch-list) -> a permanent redirect to /tools/, the one directory since 2026-12-02,
// keeping the query string, so /launch-list/?for=job&q=resume opens /tools/?for=job&q=resume. A Function and not public/_redirects:
// the Pages docs (Configuration > Redirects) say _redirects rules "are not applied to requests served by Pages Functions" and do not
// say whether a rule keeps the request's query string; a Function matches /launch-list and /launch-list/ (Functions > Routing >
// Trailing slash) and sets the address itself. An old #biz / #job / #sec link lands on /tools/ with the hash, which shows every tool.

export function launchListRedirect(request) {
  const { search } = new URL(request.url);
  return new Response(null, { status: 301, headers: { location: `/tools/${search}`, 'cache-control': 'public, max-age=86400' } });
}

export const onRequest = ({ request }) => launchListRedirect(request);
