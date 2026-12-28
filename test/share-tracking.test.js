import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { refHost, placeOf, visitSource, badgeSource, recordShare, shareList, KEEP_DAYS } from '../lib/share-tracking.js';
import { MIGRATIONS } from '../lib/migrations.js';
import * as kit from '../lib/launch-kit.js';

const NOW = Date.parse('2026-12-28T18:00:00Z');
const UA = 'Mozilla/5.0 (iPhone) Safari/605';
const req = (url, { referer, ua = UA, method = 'GET' } = {}) => new Request(url, { method, headers: { 'user-agent': ua, ...(referer ? { referer } : {}) } });
const page = q => `https://www.openorbia.com/launch/dropslop/${q || ''}`;
const badge = 'https://www.openorbia.com/live-badge/dropslop.svg';

function fakeDb({ fail, rows = [] } = {}) {
  const calls = [];
  const prepare = sql => ({ sql, args: [], bind(...a) { this.args = a; return this; }, async all() { if (fail) throw new Error(fail); return { results: rows }; } });
  return { calls, prepare, async batch(stmts) { if (fail) throw new Error(fail); calls.push(...stmts.map(s => [s.sql, s.args])); return []; } };
}

test('a referrer is kept only as a plain hostname: never a path, our own site, an address or localhost', () => {
  assert.equal(refHost('https://www.dropslop.ai/blog/post?id=7#x'), 'dropslop.ai');
  for (const r of ['https://www.openorbia.com/launch/x/kit/', 'https://openorbia.pages.dev/', 'https://abc.openorbia.pages.dev/', 'http://localhost:8788/',
    'http://192.168.1.4/', 'javascript:alert(1)', 'not a url', '', null]) assert.equal(refHost(r), '', String(r));
  assert.ok(refHost(`https://${'a'.repeat(90)}.com/`).length <= 64);
});

test('hostnames map to places: X, LinkedIn, Reddit, search engines; any other site stays as its hostname', () => {
  assert.equal(placeOf('t.co'), 'x');
  assert.equal(placeOf('x.com'), 'x');
  assert.equal(placeOf('lnkd.in'), 'linkedin');
  assert.equal(placeOf('linkedin.com'), 'linkedin');
  assert.equal(placeOf('old.reddit.com'), 'reddit');
  assert.equal(placeOf('google.co.uk'), 'search');
  assert.equal(placeOf('news.ycombinator.com'), 'hackernews');
  assert.equal(placeOf('dropslop.ai'), 'dropslop.ai');
});

test('a launch page visit counts its referrer first, then the kit tag; our own pages, crawlers and HEAD are not counted', () => {
  assert.equal(visitSource(req(page(), { referer: 'https://t.co/' })), 'x');
  assert.equal(visitSource(req(page('?via=linkedin'), { referer: 'https://t.co/' })), 'x');
  assert.equal(visitSource(req(page('?via=linkedin'))), 'linkedin');
  assert.equal(visitSource(req(page('?via=X'))), 'x');
  assert.equal(visitSource(req(page('?via=myspace'))), '');
  assert.equal(visitSource(req(page())), '');
  assert.equal(visitSource(req(page('?via=x'), { referer: 'https://www.openorbia.com/launches/' })), '');
  assert.equal(visitSource(req(page(), { referer: 'https://t.co/', ua: 'Twitterbot/1.0' })), '');
  assert.equal(visitSource(req(page(), { referer: 'https://t.co/', method: 'HEAD' })), '');
});

test('the live badge counts the site showing it; a README (GitHub image proxy) is "github"; the kit page itself is not counted', () => {
  assert.equal(badgeSource(req(badge, { referer: 'https://www.dropslop.ai/' })), 'dropslop.ai');
  assert.equal(badgeSource(req(badge, { ua: 'github-camo (876de43e)' })), 'github');
  assert.equal(badgeSource(req(badge, { referer: 'https://github.com/someone/repo' })), 'github');
  assert.equal(badgeSource(req(badge, { referer: 'https://www.openorbia.com/launch/dropslop/kit/' })), '');
  assert.equal(badgeSource(req(badge)), '');
  assert.equal(badgeSource(req(badge, { referer: 'https://www.dropslop.ai/', ua: 'Googlebot/2.1' })), '');
});

test('recording: one upsert per launch, day, kind and source; old rows go now and then; a missing table is silent', async () => {
  const db = fakeDb();
  assert.equal(await recordShare(db, 'dropslop', 'visit', 'x', NOW, () => 0.5), true);
  assert.match(db.calls[0][0], /^INSERT INTO share_counts \(slug, day, kind, source, count\) VALUES \(\?, \?, \?, \?, 1\) ON CONFLICT\(slug, day, kind, source\) DO UPDATE SET count = count \+ 1$/);
  assert.deepEqual(db.calls[0][1], ['dropslop', '2026-12-28', 'visit', 'x']);
  await recordShare(db, 'dropslop', 'badge', 'dropslop.ai', NOW, () => 0);
  assert.match(db.calls.at(-1)[0], /^DELETE FROM share_counts WHERE day < \?/);
  assert.equal(KEEP_DAYS, 90);
  assert.equal(await recordShare(db, 'dropslop', 'vote', 'x', NOW), false);
  assert.equal(await recordShare(db, 'dropslop', 'visit', '', NOW), false);
  assert.equal(await recordShare(fakeDb({ fail: 'D1_ERROR: no such table: share_counts' }), 'dropslop', 'visit', 'x', NOW), false);
});

test('the admin list groups by launch: visits per place and the sites showing the badge', async () => {
  const rows = [
    { slug: 'dropslop', name: 'DropSlop Check', launch_week: 6, kind: 'visit', source: 'x', n: 4, last_day: '2026-12-28' },
    { slug: 'dropslop', name: 'DropSlop Check', launch_week: 6, kind: 'badge', source: 'dropslop.ai', n: 9, last_day: '2026-12-29' },
  ];
  assert.deepEqual(await shareList(fakeDb({ rows }), NOW), { launches: [{ slug: 'dropslop', name: 'DropSlop Check', week: 6, visits: { x: 4 }, badges: { 'dropslop.ai': 9 }, last_day: '2026-12-29' }] });
  assert.deepEqual(await shareList(fakeDb({ fail: 'no such table: share_counts' }), NOW), { launches: [], missing: true });
});

test('the table comes with a migration and is in schema.sql; the privacy page says what is kept', () => {
  const m = MIGRATIONS.find(x => x.name.startsWith('share_counts'));
  assert.match(m.sql, /^CREATE TABLE share_counts \(slug TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL CHECK \(kind IN \('visit','badge'\)\), source TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY \(slug, day, kind, source\)\)$/);
  assert.match(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'), /CREATE TABLE IF NOT EXISTS share_counts/);
  assert.match(readFileSync(new URL('../lib/privacy.js', import.meta.url), 'utf8'), /Where launch visitors come from/);
});

test('the kit posts carry the place they are posted (?via=), nothing about the maker or the reader', () => {
  const l = { slug: 'dropslop', name: 'DropSlop', tagline: 'Spot AI slop', facts: {} };
  assert.ok(kit.xPost(l).endsWith('https://www.openorbia.com/launch/dropslop/?via=x'));
  assert.ok(kit.linkedInPost(l).endsWith('https://www.openorbia.com/launch/dropslop/?via=linkedin'));
  assert.ok(decodeURIComponent(kit.linkedInShareUrl(l)).endsWith('/launch/dropslop/?via=linkedin'));
});
