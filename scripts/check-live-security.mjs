#!/usr/bin/env node
// After a production deploy and every 6 hours: the security promises, checked on the live site (founder's request, 2026-12-28).
// The unit tests check the code; this checks what Cloudflare actually serves, which a dashboard setting or a missing _middleware.js
// can change without any test noticing.
//
// 1. The admin area never answers an anonymous visitor with data: /admin/ and /api/admin/* must be a redirect (Cloudflare Access)
//    or a 401/403/503 from lib/admin-auth.js. A 200 means the admin is open to anyone: that fails the run.
// 2. The security headers from lib/security-headers.js are on a static page, a page from Functions and the admin page.
//
//   node scripts/check-live-security.mjs
//
// Reads only: a few GETs, no cookies, redirects not followed. Exits 1 on any problem.

import { SECURITY_HEADERS } from '../lib/security-headers.js';

const SITE = process.env.BASE_URL || 'https://www.openorbia.com';
const UA = { 'user-agent': 'openorbia-live-security-check' };
const get = path => fetch(SITE + path, { redirect: 'manual', headers: UA });
const problems = [];
const STRICTER_REFERRER = ['same-origin', 'no-referrer'];

for (const path of ['/admin/', '/api/admin/me', '/api/admin/overview', '/api/admin/shares', '/api/admin/votes']) {
  const r = await get(path);
  const fine = (r.status >= 300 && r.status < 400) || [401, 403, 503].includes(r.status);
  console.log(`${fine ? 'ok  ' : 'FAIL'} ${path} answers ${r.status} to an anonymous visitor`);
  if (!fine) problems.push(`${path} answered ${r.status} to an anonymous visitor (expected a sign-in redirect or 401/403/503)`);
}

// /about/ comes from Functions, / is a static file; /admin/ is checked only when the site answers it (behind Access it is a redirect
// from Cloudflare, which sets its own headers)
const pages = ['/', '/about/', '/launches/'];
const admin = await get('/admin/');
if (admin.status === 401 || admin.status === 403) pages.push('/admin/');
for (const path of pages) {
  const r = path === '/admin/' ? admin : await get(path);
  for (const [name, want] of Object.entries(SECURITY_HEADERS)) {
    const got = r.headers.get(name);
    if (path === '/admin/' && name === 'referrer-policy' && STRICTER_REFERRER.includes(got)) continue;   // the admin sends less, on purpose
    if (got !== want) problems.push(`${path}: ${name} is ${got === null ? 'missing' : `"${got}"`}`);
  }
  console.log(`checked the security headers on ${path} (${r.status})`);
}

if (problems.length) {
  console.log(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('\nThe admin area is closed to anonymous visitors and every security header is in place.');
