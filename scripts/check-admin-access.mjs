#!/usr/bin/env node
// After a production deploy: are /admin/ and /api/admin/ behind Cloudflare Access? (lib/admin-access-check.js)
//
//   node scripts/check-admin-access.mjs
//
// Reads only: one GET per path, no cookies, redirects not followed. It never fails the deploy (the public site is fine either way);
// it prints a warning, adds the result to the run summary, and writes `locked=true` to $GITHUB_OUTPUT so the workflow can open one
// issue for it.

import { appendFileSync } from 'node:fs';
import { accessVerdict, ADMIN_PATHS } from '../lib/admin-access-check.js';

const SITE = process.env.BASE_URL || 'https://www.openorbia.com';
const lines = [];
let locked = false;
for (const path of ADMIN_PATHS) {
  let v;
  try {
    const r = await fetch(SITE + path, { redirect: 'manual', headers: { 'user-agent': 'openorbia-admin-access-check' } });
    v = accessVerdict(r.status, r.headers.get('location'));
  } catch (e) {
    v = { ok: false, reason: `could not be reached (${e.message})` };
  }
  if (!v.ok) locked = true;
  lines.push(`- ${v.ok ? 'OK' : 'PROBLEM'}: ${SITE}${path} ${v.reason}`);
}
const text = locked
  ? `Admin dashboard: Cloudflare Access is not in front of it, so no one can sign in.\n${lines.join('\n')}\nFix: Cloudflare Zero Trust -> Access -> Applications: cover www.openorbia.com/admin and www.openorbia.com/api/admin (README.md, "Admin dashboard").`
  : `Admin dashboard: behind Cloudflare Access.\n${lines.join('\n')}`;
console.log(text);
if (locked) console.log(`::warning title=Admin dashboard locked::Cloudflare Access does not cover ${SITE}/admin/`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### Admin sign-in\n\n${text}\n`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `locked=${locked}\n`);
