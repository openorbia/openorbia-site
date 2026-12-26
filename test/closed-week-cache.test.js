import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listWeek, CLOSED_WEEK_TTL_MS } from '../lib/launches.js';

// a stand-in for the real binding: listWeek caches only for real D1 bindings (class D1Database)
class D1Database {
  constructor(rows, calls) { this.rows = rows; this.calls = calls; }
  prepare() { return { bind: () => ({ all: async () => { this.calls.n++; return { results: this.rows.map(r => ({ ...r })) }; } }) }; }
}
const row = (slug, date, votes) => ({ slug, name: slug, launch_date: date, launch_week: 1, votes, screenshots: '[]', maker_links: '[]', facts: '{}' });

test('a closed week is read once per CLOSED_WEEK_TTL_MS; callers get their own copies', async () => {
  const calls = { n: 0 }, db = new D1Database([row('a', '2026-11-02', 5), row('b', '2026-11-02', 3)], calls);
  const now = Date.parse('2026-12-26T00:00:00Z');
  const first = await listWeek(db, 901, { now });
  first[0].votes = 999;
  const again = await listWeek(db, 901, { now: now + 1000 });
  assert.equal(calls.n, 1);
  assert.equal(again[0].votes, 5, 'a caller changing its copy never changes the cache');
  await listWeek(db, 901, { now: now + CLOSED_WEEK_TTL_MS });
  assert.equal(calls.n, 2, 'read again after the TTL');
  await listWeek(db, 901, { now: now + CLOSED_WEEK_TTL_MS + 1, fresh: true });
  assert.equal(calls.n, 3, 'fresh always reads');
});

test('a week whose voting is still open is always read fresh', async () => {
  const calls = { n: 0 }, db = new D1Database([row('a', '2026-12-21', 5)], calls);
  const now = Date.parse('2026-12-26T00:00:00Z');   // Week of Dec 21: voting runs until Dec 27, 11:59 PM Central
  await listWeek(db, 902, { now }); await listWeek(db, 902, { now: now + 1000 });
  assert.equal(calls.n, 2);
});
