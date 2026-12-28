// Is the admin area behind Cloudflare Access? (founder's request, 2026-12-28: the dashboard was unreachable for weeks and no check saw
// it.) When Access covers a path, a visitor who isn't signed in never reaches the site: Access answers with a redirect to
// <team>.cloudflareaccess.com. So a GET of /admin/ without cookies must be a 3xx to that host. Anything else (the site's own 401 page,
// a 200) means Access doesn't cover the path: the dashboard is locked for everyone, the founder included.

// status + Location header -> { ok, reason }
export function accessVerdict(status, location) {
  if (status >= 300 && status < 400 && location) {
    let host = '';
    try { host = new URL(location).hostname; } catch { /* a relative redirect is not Access */ }
    if (/\.cloudflareaccess\.com$/i.test(host)) return { ok: true, reason: `redirects to the Cloudflare Access sign-in (${host})` };
    return { ok: false, reason: `redirects to ${host || location}, not to a Cloudflare Access sign-in` };
  }
  return { ok: false, reason: `answers ${status} itself: Cloudflare Access does not cover this path, so no one can sign in` };
}

export const ADMIN_PATHS = ['/admin/', '/api/admin/me'];
export const ISSUE_TITLE = 'Admin dashboard is not behind Cloudflare Access';
