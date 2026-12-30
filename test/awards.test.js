// Best of the year awards and their badge (lib/awards.js)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launchClosesAt } from '../lib/time.js';
import { awardsResponse, awardBadgeResponse, awardBadgeSvg, renderAwards, shareStandings } from '../lib/awards.js';
import { kitResponse } from '../lib/launch-kit.js';
import { sitemapXml } from '../lib/seo.js';
import { canonicalRedirect } from '../lib/security-headers.js';
import { createDb, addLaunch } from './helpers/d1.js';

let db, env;
beforeEach(() => { db = createDb(); env = { DB: db }; });
const addVotes = (slug, n) => { for (let i = 0; i < n; i++) db.sql(`INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('${slug}', 'v${slug}${i}', 'x')`); };
const W1 = '2026-12-14', W2 = '2026-12-21', W3 = '2027-01-04';
const MID = launchClosesAt(W1) + 60e3;          // week 1 closed, week 2 still voting
const FINAL = launchClosesAt(W2) + 60e3;        // every 2026 week closed (week 3 is 2027)

function seed() {
  // job: w1 a 10, b 4 (of 14) ; w2 c 12, d 4, e 1 (of 17) ; sec: w2 f 3 ; 2027: g 99 (never counts)
  // shares: a 71%, c 71% (10/14 > 12/17), b 29%, d 24%, e 6% -> a 1, c 2, b 3
  for (const [slug, cat, week, date, votes] of [['a', 'job', 1, W1, 10], ['b', 'job', 1, W1, 4], ['c', 'job', 2, W2, 12], ['d', 'job', 2, W2, 4], ['e', 'job', 2, W2, 1], ['f', 'sec', 2, W2, 3], ['g', 'job', 3, W3, 99]]) {
    addLaunch(db, { slug, name: slug.toUpperCase(), category: cat, launch_week: week, launch_date: date });
    addVotes(slug, votes);
  }
}
const page = async now => (await awardsResponse({ env, now, cache: null })).text();

test('before the year ends the page shows standings from closed weeks only, and says they are not final', async () => {
  seed();
  const html = await page(MID);
  assert.ok(html.includes('Standings so far') && html.includes('after 1 of 2 Launch Weeks'));
  assert.ok(html.includes('>A<') || html.includes('<b>A</b>') || html.includes('A</b>'));
  assert.ok(!html.includes('/launch/c/'), 'a week still voting does not count');
  assert.ok(!html.includes('Final results'));
});

test('final results rank the year\'s launches per audience by their share of their own week\'s upvotes, and leave out other years', async () => {
  seed();
  const html = await page(FINAL);
  assert.ok(html.includes('Final results'));
  const order = ['a', 'c', 'b'].map(s => html.indexOf(`/launch/${s}/`));
  assert.ok(order.every(i => i > 0) && order[0] < order[1] && order[1] < order[2], 'a (10 of 14) beats c (12 of 17), though c has more upvotes');
  assert.ok(html.includes('/launch/f/') && html.includes('100% of its week’s upvotes') && html.includes('71% of its week’s upvotes'));
  assert.ok(!html.includes('/launch/g/'), '2027 launches are not in Best of 2026');
  assert.ok(!html.includes('/launch/d/') && !html.includes('/launch/e/'), 'below 3rd is not shown');
  assert.ok(html.includes('Launch Week 2'), 'each winner says its week');
  assert.ok(html.includes('<h1>') && html.includes('nobody can pay for a place'));
});

test('the award badge exists only once results are final, and only for a top 3 place', async () => {
  seed();
  const badge = (slug, now) => awardBadgeResponse({ env, params: { file: `${slug}.svg` }, now });
  assert.equal((await badge('a', MID)).status, 404, 'not before the year is final');
  const res = await badge('a', FINAL);
  assert.equal(res.status, 200);
  assert.ok((await res.text()).includes('#1 Job seekers'));
  assert.ok((await (await badge('c', FINAL)).text()).includes('#2 Job seekers'));
  assert.ok((await (await badge('b', FINAL)).text()).includes('#3 Job seekers'));
  assert.equal((await badge('d', FINAL)).status, 404);
  assert.equal((await badge('g', FINAL)).status, 404, 'a 2027 launch has no 2026 award');
  assert.equal((await badge('../x', FINAL)).status, 404);
  assert.equal((await awardBadgeResponse({ env: {}, params: { file: 'a.svg' }, now: FINAL })).status, 503);
  const svg = awardBadgeSvg({ rank: 1, tied: false, category: 'sec' });
  assert.ok(svg.includes('Best of 2026 · OpenOrbia') && !/<script|on\w+=/i.test(svg));
});

test('the maker kit offers the award badge to the year\'s top 3 once final, and to nobody else', async () => {
  seed();
  const kit = async (slug, now) => (await kitResponse({ env, params: { slug }, now })).text();
  assert.ok(!(await kit('a', MID)).includes('Best of 2026 badge'));
  const won = await kit('a', FINAL);
  assert.ok(won.includes('Best of 2026 badge') && won.includes('/award-badge/a.svg') && won.includes('optional'));
  assert.ok(!(await kit('d', FINAL)).includes('Best of 2026 badge'));
});

test('the page is in the sitemap, has a canonical address, and works with no database', async () => {
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/best-of-2026/</loc>'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/best-of-2026')).headers.get('location'), '/best-of-2026/');
  const res = await awardsResponse({ env: {}, now: MID, cache: null });
  assert.equal(res.status, 200);
  assert.ok(renderAwards({ weeks: [], closed: [], final: false, podium: [], launches: 0 }).includes('appear when the first Launch Week'));
});

test('equal shares tie exactly (no rounding), the next place skips, and launches with no upvotes never place', () => {
  const L = (slug, votes, weekTotal) => ({ slug, name: slug, category: 'biz', votes, weekTotal });
  const [biz] = shareStandings([L('x', 1, 2), L('y', 2, 4), L('z', 1, 3), L('w', 1, 4), L('n', 0, 4)]);
  assert.deepEqual(biz.entries.map(e => [e.launch.slug, e.rank, e.tied]), [['x', 1, true], ['y', 1, true], ['z', 3, false]]);
  const [close] = shareStandings([L('p', 333, 1000), L('q', 1, 3)]);   // 33.3% vs 33.33%: rounding would tie them
  assert.deepEqual(close.entries.map(e => [e.launch.slug, e.rank]), [['q', 1], ['p', 2]]);
});
