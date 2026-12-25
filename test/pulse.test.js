// GET /api/pulse (lib/pulse.js): live counts and "Trending" for the open Launch Week, nothing about voters.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pulse, pulseResponse } from '../lib/pulse.js';
import { createDb, addLaunch } from './helpers/d1.js';

const DATE = '2020-01-06';
const OPEN = Date.parse('2020-01-07T12:00:00Z');   // the Tuesday of that week: voting is open
const sql = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

function setup() {
  const db = createDb();
  for (const slug of ['a', 'b', 'c', 'd']) addLaunch(db, { slug, name: slug.toUpperCase(), launch_date: DATE });
  const vote = (slug, n, at) => { for (let i = 0; i < n; i++) db.sql(`INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('${slug}', '${slug}-${at}-${i}', '${sql(at)}')`); };
  return { db, vote };
}

test('counts every upvote; Trending is the up to 3 launches with at least 3 upvotes in the last hour', async () => {
  const { db, vote } = setup();
  vote('a', 5, OPEN - 10 * 60000);      // 5 in the last hour
  vote('b', 9, OPEN - 5 * 3600000);     // 9, all old
  vote('c', 3, OPEN - 30 * 60000);      // 3 recent
  vote('d', 2, OPEN - 60000);           // 2 recent: below the floor
  const p = await pulse(db, OPEN);
  assert.equal(p.live, true);
  assert.deepEqual(p.counts, { a: 5, b: 9, c: 3, d: 2 });
  assert.deepEqual(p.recent, { a: 5, b: 0, c: 3, d: 2 });
  assert.deepEqual(p.trending, ['a', 'c']);
  assert.ok(!JSON.stringify(p).includes('voter'), 'nothing about voters');
});

test('not live before the week opens or after it closes', async () => {
  const { db } = setup();
  assert.equal((await pulse(db, Date.parse('2020-01-01T00:00:00Z'))).live, false);
  assert.equal((await pulse(db, Date.parse('2020-02-01T00:00:00Z'))).live, false);
});

test('the response is JSON, cached briefly, and 503 without a database', async () => {
  const { db } = setup();
  const res = await pulseResponse({ request: new Request('https://www.openorbia.com/api/pulse'), env: { DB: db }, now: OPEN, cache: null });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'public, max-age=15');
  assert.equal((await res.json()).live, true);
  assert.equal((await pulseResponse({ request: new Request('https://www.openorbia.com/api/pulse'), env: {}, cache: null })).status, 503);
});
