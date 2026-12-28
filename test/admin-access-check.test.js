import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accessVerdict } from '../lib/admin-access-check.js';
import { renderDenied } from '../lib/admin-page.js';

test('the admin is behind Access only when it redirects to a cloudflareaccess.com sign-in', () => {
  assert.equal(accessVerdict(302, 'https://openorbia.cloudflareaccess.com/cdn-cgi/access/login/www.openorbia.com?x=1').ok, true);
  assert.equal(accessVerdict(401, null).ok, false);
  assert.equal(accessVerdict(200, null).ok, false);
  assert.equal(accessVerdict(302, '/admin/login').ok, false);
  assert.equal(accessVerdict(302, 'https://evil.example/cloudflareaccess.com').ok, false);
  assert.equal(accessVerdict(302, 'https://cloudflareaccess.com.evil.example/').ok, false);
});

test('the deploy runs the check after the live checks, never fails on it, and opens one issue', () => {
  const y = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.match(y, /- name: Check the admin dashboard is behind Cloudflare Access\n\s+id: admin\n\s+if: \$\{\{ !cancelled\(\) \}\}\n\s+continue-on-error: true\n\s+run: node scripts\/check-admin-access\.mjs/);
  assert.match(y, /steps\.admin\.outputs\.locked == 'true'/);
  assert.match(y, /gh issue list --state open --search/);
});

test('the sign-in page is honest: no Sign in button when Access never saw the request', () => {
  const off = renderDenied(401, 'not_signed_in');
  assert.match(off, /Sign-in isn’t switched on yet/);
  assert.doesNotMatch(off, /class="gate-btn"/);
  const expired = renderDenied(401, 'bad_token');
  assert.match(expired, /Sign in again/);
  assert.match(expired, /class="gate-btn" href="\/admin\/">Sign in</);
  assert.doesNotMatch(renderDenied(403, 'not_admin'), /class="gate-btn"/);
  assert.match(renderDenied(503, 'admin_not_configured'), /Admin area not set up/);
});

test('the live security check runs after each deploy and in the 6-hourly watch, which opens and closes its issue with it', () => {
  const deploy = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.match(deploy, /run: node scripts\/check-live-security\.mjs/);
  const watch = readFileSync(new URL('../.github/workflows/live-watch.yml', import.meta.url), 'utf8');
  assert.match(watch, /id: security\n\s+continue-on-error: true\n\s+run: node scripts\/check-live-security\.mjs/);
  assert.match(watch, /steps\.security\.outcome == 'failure'/);
  assert.match(watch, /steps\.security\.outcome == 'success' \}\}/);
});
