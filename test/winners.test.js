// Winner badges and the Hall of Fame (lib/winners.js)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launchClosesAt } from '../lib/time.js';
import { podiums, placeOf, winnerBadgeSvg, winnerBadgeResponse, hallOfFameResponse, closedText, medalClass } from '../lib/winners.js';
import { closesText } from '../lib/voting-window.js';
import { dayLabelLong } from '../lib/time.js';
import { kitResponse } from '../lib/launch-kit.js';
import { sitemapXml } from '../lib/seo.js';
import { canonicalRedirect } from '../lib/security-headers.js';
import { createDb, addLaunch } from './helpers/d1.js';

let db, env;
beforeEach(() => { db = createDb(); env = { DB: db }; });
const addVotes = (slug, n) => { for (let i = 0; i < n; i++) db.sql(`INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('${slug}', 'v${slug}${i}', 'x')`); };
const DATE = '2026-11-23';
const OPEN = launchClosesAt(DATE) - 3600e3, CLOSED = launchClosesAt(DATE) + 60e3;

function seedWeek() {
  // job: a 10, b 7, c 7, d 2 -> 1, =2, =2, 4 ; sec: e 3 alone
  for (const [slug, cat, votes] of [['a', 'job', 10], ['b', 'job', 7], ['c', 'job', 7], ['d', 'job', 2], ['e', 'sec', 3]]) {
    addLaunch(db, { slug, name: slug.toUpperCase(), category: cat, launch_week: 1, launch_date: DATE });
    addVotes(slug, votes);
  }
}

test('podiums keep places 1 to 3 per category, with ties sharing a place, and nothing below 3rd', () => {
  const L = [{ slug: 'a', name: 'A', category: 'job', votes: 10 }, { slug: 'b', name: 'B', category: 'job', votes: 7 }, { slug: 'c', name: 'C', category: 'job', votes: 7 }, { slug: 'd', name: 'D', category: 'job', votes: 2 }];
  const [job] = podiums(L);
  assert.deepEqual(job.entries.map(e => [e.launch.slug, e.rank, e.tied]), [['a', 1, false], ['b', 2, true], ['c', 2, true]]);
  assert.equal(placeOf(L, 'd'), null);
  assert.deepEqual(placeOf(L, 'b'), { rank: 2, tied: true, category: 'job' });
});

test('the badge SVG names the place, the category and the week, and escapes everything', () => {
  const svg = winnerBadgeSvg({ rank: 2, tied: true, category: 'job', week: 1 });
  assert.ok(svg.startsWith('<svg') && svg.includes('=2 Job seekers') && svg.includes('Launch Week 1 · OpenOrbia'));
  assert.ok(!/<script|on\w+=/i.test(svg));
  assert.ok(winnerBadgeSvg({ rank: 1, tied: false, category: 'sec', week: 3 }).includes('#1 Security teams'));
});

test('a winner badge exists only after voting closes, and only for a top 3 place', async () => {
  seedWeek();
  assert.equal((await winnerBadgeResponse({ env, params: { file: 'a.svg' }, now: OPEN })).status, 404, 'not before the week closes');
  const res = await winnerBadgeResponse({ env, params: { file: 'a.svg' }, now: CLOSED });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^image\/svg\+xml/);
  assert.ok((await res.text()).includes('#1 Job seekers'));
  assert.ok((await (await winnerBadgeResponse({ env, params: { file: 'c.svg' }, now: CLOSED })).text()).includes('=2 Job seekers'));
  assert.equal((await winnerBadgeResponse({ env, params: { file: 'd.svg' }, now: CLOSED })).status, 404, '4th place gets no badge');
  assert.equal((await winnerBadgeResponse({ env, params: { file: 'nope.svg' }, now: CLOSED })).status, 404);
  assert.equal((await winnerBadgeResponse({ env, params: { file: '../x.svg' }, now: CLOSED })).status, 404);
  assert.equal((await winnerBadgeResponse({ env: {}, params: { file: 'a.svg' }, now: CLOSED })).status, 503);
});

test('the maker kit offers the winner badge to top 3 launches once the week has closed, and to nobody else', async () => {
  seedWeek();
  const kit = async (slug, now) => (await kitResponse({ env, params: { slug }, now })).text();
  assert.ok(!(await kit('a', OPEN)).includes('Winner badge'));
  const won = await kit('a', CLOSED);
  assert.ok(won.includes('Winner badge') && won.includes('/winner-badge/a.svg') && won.includes('href="/hall-of-fame/"'));
  assert.ok(!(await kit('d', CLOSED)).includes('Winner badge'));
});

test('the Hall of Fame lists each closed week’s top 3 per category, links the results, and waits politely before the first close', async () => {
  seedWeek();
  const before = await (await hallOfFameResponse({ env, now: OPEN })).text();
  assert.ok(before.includes('The first winners appear when Launch Week voting closes'));
  const res = await hallOfFameResponse({ env, now: CLOSED });
  assert.equal(res.status, 200);
  const html = await res.text();
  for (const s of ['a', 'b', 'c', 'e']) assert.ok(html.includes(`href="/launch/${s}/"`), s);
  assert.ok(!html.includes('href="/launch/d/"'), '4th place is not in the Hall of Fame');
  assert.ok(html.includes('href="/launches/week-1/results/"'));
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/hall-of-fame/">'));
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/hall-of-fame/</loc>'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/hall-of-fame')).headers.get('location'), '/hall-of-fame/');
});

test('the Hall of Fame says when each week closed, read off the enforced instant, and its ranks and upvotes come from the votes table', async () => {
  seedWeek();
  // Launch Week 1 (Mon Nov 23, 2026) closed Sunday Nov 29 at 11:59 PM on the launch clock: 05:59 UTC on Nov 30
  assert.equal(new Date(launchClosesAt(DATE)).toISOString(), '2026-11-30T05:59:00.000Z');
  assert.equal(closedText(DATE), `Voting closed ${dayLabelLong(launchClosesAt(DATE))} at ${closesText(DATE)}. Final ranks.`);
  assert.ok(closedText(DATE).startsWith('Voting closed Sunday, Nov 29, 2026 at '));
  const html = await (await hallOfFameResponse({ env, now: CLOSED })).text();
  assert.ok(html.includes(`<p class="hof-when">${closedText(DATE)}</p>`));
  // the numbers are counted, not typed: A 10, then B and C tied for 2nd on 7, listed by name; E alone in Security teams
  const rows = [...html.matchAll(/aria-label="([^"]+)">[^<]+<\/span>(?:<img[^>]*>|<span class="logo[^>]*>[^<]*<\/span>)<a class="hof-name" href="\/launch\/([a-z]+)\/"><b>(?:<span class="hof-trophy" aria-hidden="true">🏆<\/span>⁠)?[^<]+<\/b><span class="hof-tag">[^<]*<\/span><span class="hof-meta"><span class="res-votes">([^<]+)</g)].map(m => [m[2], m[1], m[3]]);
  assert.deepEqual(rows, [['a', 'Rank 1', '10 upvotes'], ['b', 'Tied for rank 2', '7 upvotes'], ['c', 'Tied for rank 2', '7 upvotes'], ['e', 'Rank 1', '3 upvotes']]);
  for (let i = 0; i < 4; i++) db.sql(`INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('c', 'late${i}', 'x')`);   // more votes in the table -> a different order, with nothing else changed
  const again = await (await hallOfFameResponse({ env, now: CLOSED })).text();
  assert.ok(again.indexOf('href="/launch/c/"') < again.indexOf('href="/launch/a/"'), 'C (11) now ranks above A (10)');
});

test('Hall of Fame medals follow the shared rank: gold, silver, bronze, a tie keeps its place’s medal, and only #1 gets the trophy', async () => {
  // job: A 10, B 7, C 7 -> 1, =2, =2 ; sec: E 5, F 3, G 3 -> 1, =2, =2 ; biz: H 4, I 3, J 2, K 2 -> 1, 2, =3, =3
  seedWeek();
  for (const [slug, cat, votes] of [['f', 'sec', 3], ['g', 'sec', 3], ['h', 'biz', 4], ['i', 'biz', 3], ['j', 'biz', 2], ['k', 'biz', 2]]) {
    addLaunch(db, { slug, name: slug.toUpperCase(), category: cat, launch_week: 1, launch_date: DATE });
    addVotes(slug, votes);
  }
  for (let i = 0; i < 2; i++) db.sql(`INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('e', 'more${i}', 'x')`);
  const html = await (await hallOfFameResponse({ env, now: CLOSED })).text();
  const rows = Object.fromEntries([...html.matchAll(/<span class="([^"]+)" aria-label="([^"]+)">([^<]+)<\/span>(?:<img[^>]*>|<span class="logo[^>]*>[^<]*<\/span>)<a class="hof-name" href="\/launch\/([a-z]+)\/"><b>(<span class="hof-trophy" aria-hidden="true">🏆<\/span>⁠)?/g)]
    .map(m => [m[4], [m[1], m[2], m[3], Boolean(m[5])]]));
  const gold = 'res-rank medal medal-gold', silver = 'res-rank medal medal-silver', bronze = 'res-rank medal medal-bronze';
  assert.deepEqual(rows, {
    h: [gold, 'Rank 1', '1', true], i: [silver, 'Rank 2', '2', false], j: [bronze, 'Tied for rank 3', '3', false], k: [bronze, 'Tied for rank 3', '3', false],
    a: [gold, 'Rank 1', '1', true], b: [silver, 'Tied for rank 2', '2', false], c: [silver, 'Tied for rank 2', '2', false],
    e: [gold, 'Rank 1', '1', true], f: [silver, 'Tied for rank 2', '2', false], g: [silver, 'Tied for rank 2', '2', false],
  });
  assert.equal(medalClass(4), 'res-rank', 'below 3rd: unchanged');
  // the medal shows only the place, so it fits its circle; a tie is said in words beside the votes, and each winner has its logo
  assert.equal((html.match(/<span class="hof-tie">Tied<\/span>/g) || []).length, 6, 'B, C, F, G, J and K are tied');
  assert.equal((html.match(/<li class="hof-entry hof-first">/g) || []).length, 3, 'one #1 frame per category');
  assert.ok(html.includes('<ul class="hof-stats"><li><b>1</b> Launch Week</li><li><b>10</b> winners</li>'));
});

test('a launch with no upvotes never places: a week nobody voted in has no winners, and no badge', async () => {
  const none = [{ slug: 'a', name: 'A', category: 'biz', votes: 0 }, { slug: 'b', name: 'B', category: 'biz', votes: 0 }];
  assert.deepEqual(podiums(none), []);
  assert.equal(placeOf(none, 'a'), null);
  const some = [{ slug: 'a', name: 'A', category: 'biz', votes: 2 }, { slug: 'b', name: 'B', category: 'biz', votes: 0 }, { slug: 'c', name: 'C', category: 'biz', votes: 0 }];
  assert.deepEqual(podiums(some)[0].entries.map(e => e.launch.slug), ['a'], 'the 0-vote launches tied for 2nd do not place');
  addLaunch(db, { slug: 'z', name: 'Z', category: 'biz', launch_week: 1, launch_date: DATE });
  const res = await winnerBadgeResponse({ env, params: { slug: 'z.svg' }, now: CLOSED });
  assert.equal(res.status, 404);
});
