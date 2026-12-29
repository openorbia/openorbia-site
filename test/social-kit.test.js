// The Monday social kit (lib/social-kit.js): built only from the launch data and /api/winners; nothing is posted
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextLineup, postTexts } from '../lib/social-kit.js';
import { launchOpensAt } from '../lib/time.js';

const launches = [{ slug: 'a', name: 'Alpha', tagline: 'Does A', launch_week: 6, launch_date: '2026-12-28' }, { slug: 'b', name: 'Beta', tagline: 'Does B', launch_week: 6, launch_date: '2026-12-28' },
  { slug: 'c', name: 'Gamma', tagline: 'Does C', launch_week: 7, launch_date: '2027-01-04' }, { slug: 's', name: 'Sample', sample: true, launch_week: 6, launch_date: '2026-12-28' }];
const winners = { ok: true, week: 5, categories: [{ category: 'biz', category_name: 'Small businesses', tied: false, launches: [{ slug: 'x', name: 'Xtool', votes: 1 }] },
  { category: 'job', category_name: 'Job seekers', tied: true, launches: [{ slug: 'y', name: 'Y', votes: 3 }, { slug: 'z', name: 'Z', votes: 3 }] }] };

test('the lineup is the week opening today or next, without samples', () => {
  const l = nextLineup(launches, launchOpensAt, Date.parse('2026-12-28T15:00:00Z'));
  assert.equal(l.week, 6); assert.deepEqual(l.launches.map(x => x.slug), ['a', 'b']);
  assert.equal(nextLineup(launches, launchOpensAt, Date.parse('2026-12-31T15:00:00Z')).week, 7);
  assert.equal(nextLineup(launches, launchOpensAt, Date.parse('2027-03-01T00:00:00Z')), null);
});

test('posts name the winners with their real votes and ties, link the results and the vote page', () => {
  const { x, linkedin } = postTexts(winners, nextLineup(launches, launchOpensAt, Date.parse('2026-12-28T15:00:00Z')));
  assert.equal(x.length, 2);
  assert.match(x[0], /Small businesses: Xtool \(1 upvote\)/); assert.match(x[0], /Job seekers: Y \(3 upvotes\), Z \(3 upvotes\), tied/);
  assert.match(x[0], /(^|\s)https:\/\/www\.openorbia\.com\/launches\/week-5\/results\/(\s|$)/, 'links the results page');
  assert.match(x[1], /Launch Week 6 is live: 2 free AI tools/); assert.match(linkedin, /• Alpha: Does A/);
  assert.deepEqual(postTexts({ ok: true, week: null, categories: [] }, null), { x: [], linkedin: '' }, 'no winners and no lineup: nothing to say');
});

test('the workflow never posts or deploys: one GET to /api/winners, a branch and an issue', () => {
  const wf = readFileSync(new URL('../.github/workflows/social-kit.yml', import.meta.url), 'utf8');
  assert.ok(!/gh pr merge|wrangler|deploy|api\.x\.com|linkedin\.com\/v2/i.test(wf.replace(/never deploys/g, '')));
  assert.match(wf, /curl -fsS --max-time 20 https:\/\/www\.openorbia\.com\/api\/winners/);
  assert.match(wf, /gh issue create/);
  // never under social-kit/: a branch of that name existed and blocked the push (2026-12-28)
  assert.match(wf, /branch="social-kits\/\$day-run/);
});
