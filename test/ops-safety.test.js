import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newLaunchSlugs } from '../lib/launch-pages-check.js';

const yml = name => readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8');

test('the launches a deploy adds: new real slugs only, never samples or ones already there', () => {
  const before = { launches: [{ slug: 'old' }, { slug: 'kept' }] };
  const after = { launches: [{ slug: 'old' }, { slug: 'kept' }, { slug: 'donezo-inbox' }, { slug: 'demo', sample: true }, { slug: 'wepzy' }] };
  assert.deepEqual(newLaunchSlugs(before, after), ['donezo-inbox', 'wepzy']);
  assert.deepEqual(newLaunchSlugs(after, after), []);
  assert.deepEqual(newLaunchSlugs({}, { launches: [{ slug: 'a' }] }), ['a']);
});

test('after each production deploy, the launch pages it added are checked, and a failure opens the issue', () => {
  const d = yml('deploy.yml');
  const verify = d.slice(d.indexOf('  verify:'));
  const check = verify.indexOf('node scripts/check-launch-pages.mjs --base');
  assert.ok(check > 0, 'the check runs in the verify job');
  assert.ok(verify.indexOf('- name: Find the last deployed commit') < check, 'after finding the last deployed commit');
  assert.ok(check < verify.indexOf('Open an issue when the live site fails a check'), 'before the issue step, which runs on failure');
  assert.match(verify, /node scripts\/indexnow\.mjs --base "\$\{\{ steps\.base\.outputs\.dir \}\}"/, 'IndexNow still compares with the same commit');
});

test('the database upgrade: read-only by default, a restore point before applying, rebuilds need a typed confirm, weekly check', () => {
  const m = yml('migrate.yml');
  assert.match(m, /default: check/);
  assert.match(m, /node scripts\/migrate\.mjs --remote --dry-run/);
  const apply = m.slice(m.indexOf('- name: Save a restore point, then apply'));
  assert.match(apply, /if: \$\{\{ env\.MODE == 'apply' \}\}/);
  assert.ok(apply.indexOf('npx wrangler d1 time-travel info openorbia-db') < apply.indexOf('node scripts/migrate.mjs --remote |'), 'restore point first');
  assert.match(apply, /Could not read a Time Travel restore point, so nothing was applied/);
  assert.match(apply, /\[ "\$CONFIRM" != "rebuild" \]/);
  assert.match(m, /cron: '29 16 \* \* 3'/);
  assert.match(m, /MODE: \$\{\{ github\.event_name == 'schedule' && 'check' \|\| inputs\.mode \}\}/, 'the scheduled run only checks');
  assert.ok(!/\$\{\{ inputs\.confirm \}\}"?\s*(;|\]|$)/m.test(m.replace(/CONFIRM: \$\{\{ inputs\.confirm \}\}/, '')), 'the typed text reaches the script only through env');
  for (const uses of m.match(/uses: \S+/g)) assert.match(uses, /@[0-9a-f]{40}$/);
});

test('CLAUDE.md: CodeQL is one of the checks that must be green before a merge', () => {
  const rules = readFileSync(new URL('../CLAUDE.md', import.meta.url), 'utf8');
  assert.match(rules, /never merge a pull request whose CI \(Tests, Preview, Secret scan, CodeQL\) is not green/);
});
