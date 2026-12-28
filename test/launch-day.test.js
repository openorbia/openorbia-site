import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveWeek, launchDayEmail } from '../lib/launch-day.js';

const one = (over = {}) => ({ slug: 'orbit-notes', name: 'Orbit Notes', tagline: 'Notes that <file> themselves', maker_name: 'Sam', launch_week: 9, launch_date: '2027-01-18', ...over });
const MONDAY_MORNING = Date.parse('2027-01-18T13:17:00Z');   // 7:17 AM Central, when the workflow runs

test('the launch-day email lists every real launch of the week that is open, with its page and maker kit', () => {
  const list = [one(), one({ slug: 'beta-tool', name: 'Beta Tool' }), one({ slug: 'next-week', launch_date: '2027-01-25', launch_week: 10 }), one({ slug: 'demo', sample: true })];
  const mail = launchDayEmail(list, MONDAY_MORNING);
  assert.equal(mail.subject, 'Launch Week 9 is live: 2 tools launched Monday, Jan 18');
  assert.equal(mail.count, 2);
  assert.ok(mail.text.indexOf('Beta Tool') < mail.text.indexOf('Orbit Notes'), 'sorted by name');
  assert.match(mail.text, /https:\/\/www\.openorbia\.com\/launch\/orbit-notes\/\n {2}Maker kit: https:\/\/www\.openorbia\.com\/launch\/orbit-notes\/kit\//);
  assert.ok(!mail.text.includes('next-week') && !mail.text.includes('demo'), 'not next week, never samples');
  assert.ok(mail.html.includes('Notes that &lt;file&gt; themselves') && !mail.html.includes('<file>'), 'escaped in HTML');
});

test('nothing to send when no week is open', () => {
  assert.equal(launchDayEmail([one()], Date.parse('2027-01-17T12:00:00Z')), null);
  assert.equal(liveWeek([], MONDAY_MORNING), null);
});

test('the real data has a week open on the next launch Monday morning (the email would not be empty)', () => {
  const { launches } = JSON.parse(readFileSync(new URL('../data/launches.json', import.meta.url), 'utf8'));
  const mail = launchDayEmail(launches, MONDAY_MORNING);
  assert.ok(mail && mail.count >= 1);
});

test('the workflow runs Monday mornings, reads only, pins its actions and gives the key only to the send step', () => {
  const yml = readFileSync(new URL('../.github/workflows/launch-day-email.yml', import.meta.url), 'utf8');
  assert.match(yml, /cron: '17 13 \* \* 1'/);
  assert.match(yml, /permissions:\n {2}contents: read/);
  assert.ok(!/write/.test(yml.replace(/#.*$/gm, '')), 'no write permission');
  for (const uses of yml.match(/uses: \S+/g)) assert.match(uses, /@[0-9a-f]{40}$/);
  assert.equal((yml.match(/secrets\.BREVO_API_KEY/g) || []).length, 1);
});

test('the Monday report adds the live page check and last week\'s winners', async () => {
  const { reportParts } = await import('../lib/launch-day.js');
  const ok = reportParts({ health: { checked: 3, failed: [] } });
  assert.match(ok.text, /all 3 launch pages load/);
  const bad = reportParts({ health: { checked: 3, failed: [{ slug: 'x', name: 'X Tool', status: 404 }] }, winners: { ok: true, week: 5, results_url: '/launches/week-5/results/', categories: [{ category_name: 'Developers', tied: false, launches: [{ name: 'Alpha', votes: 12 }] }] } });
  assert.match(bad.text, /2 of 3 launch pages load\. Not loading: X Tool \(404\)/);
  assert.match(bad.text, /Launch Week 5 winners:\n  Developers: Alpha \(12\)/);
  assert.match(bad.html, /Final results/);
  assert.ok(!bad.html.includes('<script'));
  assert.deepEqual(reportParts({}), { text: '', html: '' });
});
