// The automation added 2026-12-03: the live check after a deploy (scripts/audit-live.mjs), and the weekly data refresh PR
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { readPage, analyze, report, getWithRetry } from '../scripts/audit-live.mjs';

const wf = f => readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8');
const job = (y, name) => { const i = y.indexOf(`\n  ${name}:`); const rest = y.slice(i + 1); const n = rest.slice(1).search(/\n  [a-z-]+:/); return n < 0 ? rest : rest.slice(0, n + 1); };
const pinned = y => { for (const [, ref] of y.matchAll(/uses: [^@\s]+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/, 'actions pinned to a full commit SHA'); };

const page = (over = {}) => ({ url: 'https://www.openorbia.com/a/', status: 200, title: 'A | OpenOrbia', desc: 'About a thing.', canonical: 'https://www.openorbia.com/a/', h1: 1, og: true, noAlt: 0, links: [], imgs: [], ...over });

test('CodeQL runs on every pull request as "Analyze JavaScript", the check the main ruleset requires (public since 2026-12-14)', () => {
  assert.ok(existsSync(new URL('../.github/workflows/codeql.yml', import.meta.url)));
  const y = wf('codeql.yml');
  assert.match(y, /^\s+pull_request:/m);
  assert.match(y, /name: Analyze JavaScript/);
  assert.match(y, /^permissions:\n\s+contents: read/m);
  pinned(y);
});

test('the audit reads a page like a person would, and fails on the problems that matter but only notes the rest', () => {
  const html = '<html><head><title>T | OpenOrbia</title><meta name="description" content="D"><link rel="canonical" href="https://www.openorbia.com/x/"></head><body><h1>Hi</h1><a href="/y/?q=1#z">y</a><a href="//evil.example/">e</a><img src="/i.png" alt=""><img src="/j.png"></body></html>';
  const p = readPage('https://www.openorbia.com/x/', 200, html);
  assert.deepEqual([p.title, p.desc, p.canonical, p.h1, p.og, p.noAlt, p.links, p.imgs], ['T | OpenOrbia', 'D', 'https://www.openorbia.com/x/', 1, false, 1, ['/y/'], ['/i.png', '/j.png']]);
  assert.deepEqual(analyze([page()]).fail, []);
  const bad = analyze([page({ status: 404 }), page({ url: 'https://www.openorbia.com/b/', title: '', canonical: 'x', h1: 2, noAlt: 1 }), page({ url: 'https://www.openorbia.com/c/', canonical: 'https://www.openorbia.com/c/' }), page({ url: 'https://www.openorbia.com/d/', canonical: 'https://www.openorbia.com/d/' })], [['/gone/', 404, 'https://www.openorbia.com/a/']]);
  const text = bad.fail.join('\n');
  for (const s of ['HTTP 404', 'no title', 'canonical is x', '2 h1 elements', 'without alt', 'duplicate title "A | OpenOrbia"', '/gone/: 404']) assert.ok(text.includes(s), s);
  const notes = analyze([page({ title: 'x'.repeat(70), desc: 'y'.repeat(180), og: false })]);
  assert.deepEqual(notes.fail, []);
  assert.equal(notes.note.length, 3, 'long title, long description and missing og:image are notes, not failures');
  assert.match(report('https://www.openorbia.com', 1, 0, { fail: [], note: [] }), /No failures/);
});

test('the deploy workflow verifies the live site after production: read-only, retried, an issue on failure, no Cloudflare token', () => {
  const y = wf('deploy.yml');
  const v = job(y, 'verify');
  assert.match(v, /needs: production/);
  assert.ok(v.includes('node scripts/check-live.mjs') && v.includes('node scripts/audit-live.mjs'));
  assert.match(v, /for attempt in 1 2 3/);
  assert.match(v, /permissions:\n\s+contents: read\n\s+issues: write/);
  assert.ok(v.includes('gh issue create') && v.includes('if: ${{ failure() }}'));
  assert.doesNotMatch(v, /CLOUDFLARE|pages deploy|workflow_dispatch/);
  assert.ok(job(y, 'production').indexOf('pages deploy') > -1 && !job(y, 'production').includes('audit-live'), 'the deploy job itself is unchanged');
  pinned(y);
});

test('the weekly data refresh only opens a pull request: scheduled and by hand, tests first, never merges, never deploys, pinned actions', () => {
  const y = wf('refresh-data.yml');
  assert.match(y, /^on:\n  schedule:\n    - cron: '0 17 \* \* 1'[^\n]*\n  workflow_dispatch:/m);
  assert.doesNotMatch(y, /^\s+(push|pull_request):/m);
  assert.match(y, /^permissions:\n  contents: read$/m);
  assert.match(y, /permissions:\n\s+contents: write\n\s+pull-requests: write/);
  assert.ok(y.indexOf('npm run fetch:stars') < y.indexOf('npm run build:home') && y.indexOf('npm run build:home') < y.indexOf('npm test') && y.indexOf('npm test') < y.indexOf('gh pr create'));
  assert.ok(y.includes('git diff --quiet') && y.includes('No change this week.'), 'nothing is opened when nothing changed');
  assert.doesNotMatch(y, /gh pr merge|--auto|CLOUDFLARE|pages deploy|git push origin main|git push --force/);
  pinned(y);
});

test('the live audit retries a dropped connection or a 5xx twice, but never a real 404', async () => {
  const wait = async () => {};
  let n = 0;
  const flaky = async () => { n++; if (n < 3) throw new Error('reset'); return { status: 200 }; };
  assert.equal((await getWithRetry('u', {}, { fetchImpl: flaky, wait })).status, 200);
  assert.equal(n, 3);
  n = 0;
  assert.equal((await getWithRetry('u', {}, { fetchImpl: async () => { n++; return { status: 404 }; }, wait })).status, 404);
  assert.equal(n, 1, 'a 404 is an answer');
  n = 0;
  await assert.rejects(getWithRetry('u', {}, { fetchImpl: async () => { n++; throw new Error('down'); }, wait }), /down/);
  assert.equal(n, 3, 'it gives up after three tries and the failure is reported');
  n = 0;
  assert.equal((await getWithRetry('u', {}, { fetchImpl: async () => { n++; return { status: 503 }; }, wait })).status, 503);
  assert.equal(n, 3);
});
