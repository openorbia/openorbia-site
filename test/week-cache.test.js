import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentWeek, WEEKS_TTL_MS } from '../lib/launches.js';

const fakeDb = (rows, calls) => ({ prepare: () => ({ all: async () => { calls.n++; return { results: rows }; } }) });

test('the week list is read once per WEEKS_TTL_MS and then asked again', async () => {
  const calls = { n: 0 }, db = fakeDb([{ week: 5, launch_date: '2026-12-28' }], calls);
  const t = Date.parse('2026-12-26T00:00:00Z');
  assert.equal((await currentWeek(db, t)).week, 5);
  await currentWeek(db, t + 1000); await currentWeek(db, t + WEEKS_TTL_MS - 1);
  assert.equal(calls.n, 1, 'served from the isolate for five minutes');
  await currentWeek(db, t + WEEKS_TTL_MS);
  assert.equal(calls.n, 2, 'then read again');
});

test('another database never gets the cached weeks, and an empty list is not kept', async () => {
  const a = { n: 0 }, b = { n: 0 }, t = Date.parse('2026-12-26T00:00:00Z');
  await currentWeek(fakeDb([{ week: 5, launch_date: '2026-12-28' }], a), t);
  assert.equal(await currentWeek(fakeDb([], b), t), null);
  const empty = fakeDb([], b);
  await currentWeek(empty, t); await currentWeek(empty, t);
  assert.equal(b.n, 3);
});
