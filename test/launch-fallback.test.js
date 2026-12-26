import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchResponse, leaderboardResponse, PAUSED_NOTE } from '../lib/pages.js';
import { bundledLaunches, fallbackCurrentWeek, fallbackWeek } from '../lib/launch-fallback.js';
import { currentWeek } from '../lib/launches.js';

// D1 once the free plan's daily reads are used up: every query throws
const brokenDb = { prepare: () => { throw new Error('D1_ERROR: daily limit'); } };
const env = { DB: brokenDb };
const esc = s => s.replace(/'/g, '&#39;');

test('the leaderboard falls back to the bundled lineup, by name, with voting marked as paused and no counts', async () => {
  const now = Date.parse('2026-12-26T05:30:00Z');
  const week = fallbackCurrentWeek(now);
  assert.ok(week && week.open, 'a week is open on Dec 26');
  const res = await leaderboardResponse({ request: new Request('https://www.openorbia.com/launches/'), env, now });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes(esc(PAUSED_NOTE)));
  const lineup = fallbackWeek(week.week);
  assert.ok(lineup.length > 0);
  for (const l of lineup) assert.ok(html.includes(`href="/launch/${l.slug}/"`), l.slug);
  assert.ok(!/data-state="(ready|voted)"/.test(html), 'no button that would try to vote');
  assert.match(html, /data-state="paused"[^>]*disabled/);
  assert.ok(!html.includes('Voting opens at') && !html.includes('Final results'));
});

test('a launch page falls back too; an unknown slug is still unavailable, not invented', async () => {
  const now = Date.parse('2026-12-26T05:30:00Z');
  const slug = fallbackWeek(fallbackCurrentWeek(now).week)[0].slug;   // a launch whose voting is open
  const ok = await launchResponse({ request: new Request(`https://www.openorbia.com/launch/${slug}/`), env, params: { slug }, now });
  assert.equal(ok.status, 200);
  const html = await ok.text();
  assert.ok(html.includes(esc(PAUSED_NOTE)) && html.includes('data-state="paused"'));
  const miss = await launchResponse({ request: new Request('https://www.openorbia.com/launch/not-a-launch/'), env, params: { slug: 'not-a-launch' }, now });
  assert.equal(miss.status, 503);
});

test('the bundled week matches what the database answers for the same launches', async () => {
  const rows = bundledLaunches();
  const first = new Map();
  for (const l of rows) if (!first.has(l.launch_week) || l.launch_date < first.get(l.launch_week)) first.set(l.launch_week, l.launch_date);
  const db = { prepare: () => ({ all: async () => ({ results: [...first].sort((a, b) => a[0] - b[0]).map(([week, launch_date]) => ({ week, launch_date })) }) }) };
  for (const t of ['2026-11-20T00:00:00Z', '2026-12-26T05:30:00Z', '2027-01-06T12:00:00Z', '2027-03-01T00:00:00Z']) {
    const now = Date.parse(t);
    assert.deepEqual(fallbackCurrentWeek(now, rows), await currentWeek(db, now), t);
  }
});

test('the MCP tool this_weeks_launches answers from the bundled lineup when D1 cannot be read', async () => {
  const { callTool } = await import('../lib/mcp.js');
  const now = Date.parse('2026-12-26T05:30:00Z');
  const r = await callTool('this_weeks_launches', {}, { env, now });
  assert.equal(r.isError, false);
  assert.equal(r.structuredContent.week, fallbackCurrentWeek(now).week);
  assert.equal(r.structuredContent.launches.length, fallbackWeek(r.structuredContent.week).length);
  assert.ok(!JSON.stringify(r).includes('"votes"'));
});

test('before its week opens, a fallback launch page reads as usual: no pause note, "Soon"', async () => {
  const now = Date.parse('2026-12-26T05:30:00Z');
  const next = bundledLaunches().find(l => l.launch_week === fallbackCurrentWeek(now).week + 1);
  const res = await launchResponse({ request: new Request(`https://www.openorbia.com/launch/${next.slug}/`), env, params: { slug: next.slug }, now });
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.ok(!html.includes(esc(PAUSED_NOTE)) && html.includes('data-state="closed"'));
});
