import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOOLS } from '../public/assets/tools.js';
import { launchClosesAt } from '../lib/time.js';

// The rule (founder, 2026-12-21): every tool that launches on OpenOrbia joins the /tools/ directory once its Launch Week's voting
// closes, and stays there. README: "A tool launches on the homepage for one week of voting, then lives here for good."
// This test fails as soon as a week has closed and any of its launches has no directory entry, so a missed tool blocks the next
// pull request. To fix it, add the tool to public/assets/tools.js and data/free-facts.json (facts from its launch entry and docs).

const launches = JSON.parse(readFileSync(new URL('../data/launches.json', import.meta.url), 'utf8')).launches.filter(l => !l.sample);
const inDirectory = new Set(TOOLS.map(t => t.slug));

export function missingFromDirectory(list, slugs, now = Date.now()) {
  return list.filter(l => now >= launchClosesAt(l.launch_date) && !slugs.has(l.slug)).map(l => `${l.slug} (Launch Week ${l.launch_week})`);
}

test('every launch whose week has closed is in the /tools/ directory', () => {
  assert.deepEqual(missingFromDirectory(launches, inDirectory), [],
    'add these launched tools to public/assets/tools.js and data/free-facts.json');
});

test('the check ignores weeks that are still open or upcoming, and catches a closed one', () => {
  const list = [{ slug: 'a', launch_week: 9, launch_date: '2026-12-14' }, { slug: 'b', launch_week: 10, launch_date: '2027-03-01' }];
  const during = Date.parse('2026-12-16T12:00:00Z'), after = Date.parse('2026-12-22T12:00:00Z');
  assert.deepEqual(missingFromDirectory(list, new Set(), during), []);
  assert.deepEqual(missingFromDirectory(list, new Set(), after), ['a (Launch Week 9)']);
  assert.deepEqual(missingFromDirectory(list, new Set(['a']), after), []);
});
