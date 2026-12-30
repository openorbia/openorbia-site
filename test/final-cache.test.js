import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finalPage, closedWeekCount, weekClosed, FRESH_SECONDS, KEEP_SECONDS } from '../lib/final-cache.js';
import { hallOfFameResponse } from '../lib/winners.js';
import { resultsResponse } from '../lib/results.js';

// a Cache API stand-in: match/put by URL, honouring nothing else
function fakeCache() {
  const store = new Map();
  return { store, async match(req) { const r = store.get(req.url); return r ? r.clone() : undefined; }, async put(req, res) { store.set(req.url, res.clone()); } };
}
const L = [{ slug: 'a', launch_week: 1, launch_date: '2026-11-23' }, { slug: 'b', launch_week: 2, launch_date: '2026-11-30' }, { slug: 's', launch_week: 9, launch_date: '2026-11-23', sample: true }];
const AFTER_1 = Date.parse('2026-12-01T12:00:00Z');   // week 1 closed, week 2 still open

test('closed weeks come from the data file dates, never samples', () => {
  assert.equal(closedWeekCount(AFTER_1, L), 1);
  assert.equal(weekClosed(1, AFTER_1, L), true);
  assert.equal(weekClosed(2, AFTER_1, L), false);
  assert.equal(weekClosed(9, AFTER_1, L), false);
  assert.ok(closedWeekCount(Date.parse('2027-06-01T00:00:00Z')) >= 5, 'the real file');
});

test('a final page is built once, then served from the cache; a failed build serves the last good copy', async () => {
  const cache = fakeCache(), later = [];
  let builds = 0;
  const ok = async () => { builds++; return new Response('<p>final</p>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }); };
  const r1 = await finalPage('/x/', ok, { cache, waitUntil: p => later.push(p) });
  await Promise.all(later);
  assert.equal(await r1.text(), '<p>final</p>');
  assert.equal(builds, 1);
  assert.equal(cache.store.size, 2, 'a fresh copy and a last good copy');
  const keys = [...cache.store.keys()];
  assert.ok(keys.some(k => /\/__final\/x\/\?closed=\d+&host=[^&]+&build=dev$/.test(k)) && keys.some(k => /\/__final-keep\/x\/\?closed=\d+&host=[^&]+$/.test(k)));
  assert.match(cache.store.get(keys.find(k => k.includes('__final/'))).headers.get('cache-control'), new RegExp(`max-age=${FRESH_SECONDS}$`));
  assert.match(cache.store.get(keys.find(k => k.includes('__final-keep/'))).headers.get('cache-control'), new RegExp(`max-age=${KEEP_SECONDS}$`));
  const r2 = await finalPage('/x/', ok, { cache });
  assert.equal(await r2.text(), '<p>final</p>');
  assert.equal(builds, 1, 'served from the cache: nothing rebuilt');
  // the fresh copy expired; the database is down: the last good copy is served
  cache.store.delete(keys.find(k => k.includes('__final/')));
  const down = async () => new Response('unavailable', { status: 503 });
  const r3 = await finalPage('/x/', down, { cache });
  assert.equal(r3.status, 200);
  assert.equal(await r3.text(), '<p>final</p>');
  // nothing kept and the database is down: the 503 stays a 503 (never stored)
  const r4 = await finalPage('/y/', down, { cache: fakeCache() });
  assert.equal(r4.status, 503);
  const r5 = await finalPage('/z/', async () => { throw new Error('boom'); }, { cache: fakeCache() });
  assert.equal(r5.status, 503);
});

test('without a cache (tests, local) pages are built as before', async () => {
  const res = await hallOfFameResponse({ env: {}, now: AFTER_1 });
  assert.equal(res.status, 200);
  const nf = await resultsResponse({ env: {}, params: { week: 'nope' } });
  assert.equal(nf.status, 404);
});

test('the hall of fame and a closed week go through the cache; an open week never does', async () => {
  const now = Date.parse('2027-06-01T00:00:00Z');
  const cache = fakeCache();
  const down = { DB: { prepare() { throw new Error('D1 daily limit'); } } };
  // first visit with a working build is simulated by putting a kept copy in place, then the database fails
  await finalPage('/hall-of-fame/', async () => new Response('<h1>HoF</h1>', { status: 200 }), { now, cache });
  const res = await hallOfFameResponse({ env: down, now, cache });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '<h1>HoF</h1>');
  const open = await resultsResponse({ env: down, params: { week: 'week-999' }, now, cache });
  assert.notEqual(open.status, 200, 'a week that is not closed is never served from the cache');
});

test('each host keeps its own cached copy, so a preview never fills the live site\'s cache', async () => {
  const store = new Map();
  const cache = { match: async k => store.get(k.url)?.clone(), put: async (k, r) => { store.set(k.url, r); } };
  const now = Date.now() + 365 * 86400e3;
  const page = (host, text) => finalPage('/hall-of-fame/', async () => new Response(text, { status: 200 }), { now, cache, host });
  await page('pr-1.openorbia.pages.dev', 'preview');
  assert.equal(await (await page('www.openorbia.com', 'live')).text(), 'live');
  assert.equal(await (await page('www.openorbia.com', 'other')).text(), 'live', 'the live copy is reused');
  assert.equal(await (await page('pr-1.openorbia.pages.dev', 'x')).text(), 'preview');
});

test('both deploys stamp the commit into lib/build-id.js before uploading, so a new deploy never serves the last deploy\'s cached pages', async () => {
  const { readFileSync } = await import('node:fs');
  const wf = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const deploys = [...wf.matchAll(/pages deploy/g)].map(m => m.index);
  assert.equal(deploys.length, 2);
  for (const at of deploys) {
    const before = wf.slice(0, at), stamp = before.lastIndexOf('> lib/build-id.js'), prevDeploy = before.lastIndexOf('pages deploy');
    assert.ok(stamp > prevDeploy, 'the stamp step runs in the same job, before the upload');
  }
  assert.match(readFileSync(new URL('../lib/build-id.js', import.meta.url), 'utf8'), /export const BUILD_ID = 'dev';/);
});
