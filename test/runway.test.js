// Launch Week runway (lib/runway.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runway, runwayIssue, MIN_LAUNCHES } from '../lib/runway.js';

const week = (date, n) => Array.from({ length: n }, (_, i) => ({ slug: `${date}-${i}`, launch_date: date }));

test('counts consecutive filled weeks from next Monday, and warns under 4', () => {
  const list = [...week('2027-01-04', 10), ...week('2027-01-11', MIN_LAUNCHES), ...week('2027-01-18', 3), ...week('2027-01-25', 20), { slug: 's', sample: true, launch_date: '2027-01-18' }];
  const r = runway(list, Date.parse('2026-12-30T12:00:00Z'));
  assert.equal(r.weeks[0].date, '2027-01-04');
  assert.deepEqual([r.filled, r.lastFilled, r.firstEmpty, r.warn], [2, '2027-01-11', '2027-01-18', true]);
  assert.match(runwayIssue(r), /Launch Week runway: 2 weeks left/); assert.match(runwayIssue(r), /\| 2027-01-18 \| 3 \|/);
  const sunday = runway(list, Date.parse('2027-01-03T20:00:00Z'));
  assert.equal(sunday.weeks[0].date, '2027-01-04', 'on a Sunday the next week is tomorrow');
});

test('the real lineup today: the result is consistent, and the workflow only opens issues', () => {
  const r = runway(JSON.parse(readFileSync(new URL('../data/launches.json', import.meta.url), 'utf8')).launches);
  assert.equal(r.warn, r.filled < 4);
  const wf = readFileSync(new URL('../.github/workflows/runway.yml', import.meta.url), 'utf8');
  assert.ok(!/contents: write|git push/.test(wf));
});
