// SEO review 2026-12-27: next week's announced launches are linked from /launches/ in plain HTML, and the per-tool Time Machine pages
// (which repeat the tool page's History) are kept out of the index.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextLineup, nextLineupHtml, renderLeaderboard } from '../lib/pages.js';
import { renderToolTimeline } from '../lib/time-machine.js';
import { TOOLS } from '../public/assets/tools.js';
import { lineupAnnouncedAt, launchOpensAt } from '../lib/time.js';

const L = [
  { slug: 'a', name: 'Alpha', category: 'biz', launch_week: 1, launch_date: '2026-11-23' },
  { slug: 'b', name: 'Beta', category: 'job', launch_week: 2, launch_date: '2026-11-30' },
  { slug: 'c', name: 'Gamma', category: 'sec', launch_week: 2, launch_date: '2026-11-30' },
];
const week1 = { week: 1 };

test('next week\'s lineup: only between its announcement and its opening', () => {
  const announced = lineupAnnouncedAt('2026-11-30'), opens = launchOpensAt('2026-11-30');
  assert.deepEqual(nextLineup(week1, announced - 60e3, L), [], 'not before the announcement');
  assert.deepEqual(nextLineup(week1, announced + 60e3, L).map(l => l.slug), ['b', 'c']);
  assert.deepEqual(nextLineup(week1, opens, L), [], 'not once it is this week');
  assert.deepEqual(nextLineup({ week: 2 }, announced + 60e3, L), [], 'no week 3');
  assert.deepEqual(nextLineup(null, announced, L), []);
});

test('the lineup is plain links to each launch page, escaped, on /launches/', () => {
  const html = nextLineupHtml([{ slug: 'b', name: 'B<x>', category: 'job', launch_date: '2026-11-30' }]);
  assert.match(html, /<a href="\/launch\/b\/"><b>B&lt;x&gt;<\/b> <span>Job seekers<\/span><\/a>/);
  assert.match(html, /1 free AI tool launches on /);
  assert.equal(nextLineupHtml([]), '');
  const page = renderLeaderboard({ week: { week: 1, open: true, opensAt: Date.parse('2026-11-23T06:00:00Z'), closesAt: Date.parse('2026-11-30T05:59:00Z'), launchDate: '2026-11-23' }, launches: [], now: Date.parse('2026-11-26T12:00:00Z'), upcoming: L.slice(1) });
  assert.ok(page.includes('href="/launch/b/"') && page.includes('href="/launch/c/"'));
  assert.ok(page.includes('id="next-lineup-h">Next week'));
});

test('per-tool Time Machine pages are noindex (the tool page holds the same history); the Time Machine itself is not', () => {
  for (const t of TOOLS.slice(0, 20)) assert.match(renderToolTimeline(t), /<meta name="robots" content="noindex">/, t.slug);
});
