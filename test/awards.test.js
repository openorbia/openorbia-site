// Best of the year awards and their badge (lib/awards.js)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launchClosesAt } from '../lib/time.js';
import { awardsResponse, awardBadgeResponse, awardBadgeSvg, renderAwards } from '../lib/awards.js';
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
  // job: w1 a 10, b 4 ; w2 c 12, d 4, e 1 ; sec: w2 f 3 ; 2027: g 99 (never counts)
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

test('final results pool the year\'s weeks per audience, share tied places, and leave out other years', async () => {
  seed();
  const html = await page(FINAL);
  assert.ok(html.includes('Final results'));
  assert.ok(html.includes('/launch/c/') && html.includes('/launch/a/') && html.includes('/launch/f/'));
  assert.ok(!html.includes('/launch/g/'), '2027 launches are not in Best of 2026');
  assert.ok(!html.includes('/launch/e/'), '5th place is not shown');
  assert.ok(html.includes('Launch Week 2') && html.includes('Tied'), 'b and d share 3rd; each winner says its week');
  assert.ok(html.includes('<h1>') && html.includes('nobody can pay for a place'));
});

test('the award badge exists only once results are final, and only for a top 3 place', async () => {
  seed();
  const badge = (slug, now) => awardBadgeResponse({ env, params: { file: `${slug}.svg` }, now });
  assert.equal((await badge('a', MID)).status, 404, 'not before the year is final');
  const res = await badge('c', FINAL);
  assert.equal(res.status, 200);
  assert.ok((await res.text()).includes('#1 Job seekers'));
  assert.ok((await (await badge('b', FINAL)).text()).includes('=3 Job seekers'));
  assert.equal((await badge('e', FINAL)).status, 404);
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
  const won = await kit('c', FINAL);
  assert.ok(won.includes('Best of 2026 badge') && won.includes('/award-badge/c.svg') && won.includes('optional'));
  assert.ok(!(await kit('e', FINAL)).includes('Best of 2026 badge'));
});

test('the page is in the sitemap, has a canonical address, and works with no database', async () => {
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/best-of-2026/</loc>'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/best-of-2026')).headers.get('location'), '/best-of-2026/');
  const res = await awardsResponse({ env: {}, now: MID, cache: null });
  assert.equal(res.status, 200);
  assert.ok(renderAwards({ weeks: [], closed: [], final: false, podium: [], launches: 0 }).includes('appear when the first Launch Week'));
});
