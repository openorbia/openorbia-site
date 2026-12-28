import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchWindowAt } from '../lib/launch-window.js';

const at = iso => Date.parse(iso);

test('deploys pause two hours either side of a Monday 12:00 AM Central opening', () => {
  // Week 6 opens Mon 2026-12-28 at 00:00 CST = 06:00 UTC
  assert.equal(launchWindowAt(at('2026-12-28T06:00:00Z')).date, '2026-12-28');
  assert.ok(launchWindowAt(at('2026-12-28T04:01:00Z')), 'Sunday 10:01 PM Central');
  assert.ok(launchWindowAt(at('2026-12-28T07:59:00Z')), 'Monday 1:59 AM Central');
  assert.equal(launchWindowAt(at('2026-12-28T03:59:00Z')), null, 'Sunday 9:59 PM Central');
  assert.equal(launchWindowAt(at('2026-12-28T08:00:00Z')), null, 'Monday 2:00 AM Central');
  assert.equal(launchWindowAt(at('2026-12-30T06:00:00Z')), null, 'a Wednesday midnight');
});

test('the window follows daylight saving time', () => {
  // Mon 2027-06-07 00:00 CDT = 05:00 UTC
  assert.equal(launchWindowAt(at('2027-06-07T05:00:00Z')).opens, at('2027-06-07T05:00:00Z'));
  assert.ok(launchWindowAt(at('2027-06-07T03:30:00Z')));
  assert.equal(launchWindowAt(at('2027-06-07T07:00:00Z')), null);
});
