// Who links to OpenOrbia (lib/backlink-check.js, scripts/check-backlinks.mjs, .github/workflows/backlink-check.yml)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linksBack, dueLaunches, buildReport, buildListingsReport } from '../lib/backlink-check.js';
import { launchOpensAt } from '../lib/time.js';

test('finds a link to openorbia.com and tells dofollow from nofollow', () => {
  assert.deepEqual(linksBack('<a href="https://www.openorbia.com/launch/x/"><img src="https://www.openorbia.com/live-badge/x.svg"></a>'), { found: true, dofollow: true, where: '/launch/x/' });
  assert.deepEqual(linksBack('<a rel="nofollow noopener" href="https://openorbia.com/tool/x/">b</a>'), { found: true, dofollow: false, where: '/tool/x/' });
  assert.equal(linksBack('<a rel="ugc" href="https://www.openorbia.com/">a</a><a href="https://www.openorbia.com/tool/y/">b</a>').dofollow, true);
  assert.equal(linksBack('<img src="https://www.openorbia.com/badge/verified-free.svg">').found, false, 'an image alone is not a link');
  assert.equal(linksBack('<a href="https://notopenorbia.com/">x</a><a href="https://openorbia.com.evil.example/">y</a>').found, false);
  assert.equal(linksBack('<a href="/about/">ours</a>').found, false);
});

test('checks launches with their own website once the lineup is announced, never GitHub pages', () => {
  const now = launchOpensAt('2026-12-28');
  const l = (slug, website_url, launch_date) => ({ slug, name: slug, website_url, launch_date });
  const got = dueLaunches([l('a', 'https://a.example/', '2026-12-21'), l('b', null, '2026-12-21'), l('c', 'https://github.com/c/c', '2026-12-21'), l('d', 'https://d.example/', '2026-12-28'), l('e', 'https://e.example/', '2027-01-18'), l('f', 'not a url', '2026-12-21')], now);
  assert.deepEqual(got.map(x => x.slug), ['a', 'd']);
  const { launches } = JSON.parse(readFileSync(new URL('../data/launches.json', import.meta.url), 'utf8'));
  assert.ok(dueLaunches(launches, launchOpensAt('2027-03-01')).length > 100);
});

test('the report groups the launches and keeps addresses as code', () => {
  const now = launchOpensAt('2026-12-28');
  const L = (name, d) => ({ name, slug: name, launch_date: d, website_url: `https://${name}.example/` });
  const md = buildReport([
    { launch: L('yes', '2026-12-21'), status: 'dofollow', detail: '/launch/yes/' },
    { launch: L('nf', '2026-12-21'), status: 'nofollow', detail: '/' },
    { launch: L('old', '2026-12-21'), status: 'none', detail: '' },
    { launch: L('new', '2027-01-04'), status: 'none', detail: '' },
    { launch: L('err', '2026-12-21'), status: 'error', detail: 'HTTP 403' },
  ], { date: '2026-12-28', now });
  assert.match(md, /5 launches with their own website checked .*1 link to OpenOrbia, 1 link with "nofollow", 2 don't link yet, 1 could not be read\./);
  assert.match(md, /## Links to OpenOrbia\n\n- \*\*yes\*\* \(2026-12-21\) ` https:\/\/yes\.example\/ `/);
  assert.match(md, /## No link yet: launched\n\n- \*\*old\*\*/);
  assert.match(md, /## No link yet: launching soon\n\n- \*\*new\*\*/);
  assert.match(md, /A listing never depends on this/);
});

test('the workflow is weekly, read-only on the repository, and keeps one issue', () => {
  const wf = readFileSync(new URL('../.github/workflows/backlink-check.yml', import.meta.url), 'utf8');
  assert.match(wf, /schedule:\n\s+- cron: '\d+ \d+ \* \* \d'/);
  assert.match(wf, /permissions:\n\s+contents: read\n\s+issues: write\n/);
  assert.match(wf, /persist-credentials: false/);
  assert.doesNotMatch(wf, /git push|gh pr |contents: write|send|mail/i);
});

test('listings: lost links are listed to ask back, unreadable pages are never called lost, and the page list is public URLs only', () => {
  const page = n => ({ name: n, url: `https://example.com/${n}` });
  const md = buildListingsReport([
    { page: page('a'), status: 'dofollow', detail: '/' },
    { page: page('b'), status: 'none', detail: '' },
    { page: page('c'), status: 'error', detail: 'HTTP 403' },
  ]);
  assert.match(md, /### Link gone: ask for it back\n\n- \*\*b\*\*/);
  assert.ok(!/Link gone[\s\S]*\*\*c\*\*[\s\S]*<details>/.test(md.split('<details>')[0].replace(/[\s\S]*Link gone/, '')), 'c is not in the lost list');
  assert.match(md, /Could not be read \(1\)/);
  assert.equal(buildListingsReport([]), '');
  const { pages } = JSON.parse(readFileSync(new URL('../data/listed-on.json', import.meta.url), 'utf8'));
  assert.ok(pages.length >= 1);
  for (const p of pages) { assert.ok(p.name && new URL(p.url).protocol === 'https:', p.url); assert.ok(!/openorbia\.com$/.test(new URL(p.url).hostname), 'pages on other sites only'); }
});
