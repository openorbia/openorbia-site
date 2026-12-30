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
  // w1 job: a 10, h 10 (tied #1), b 4 ; w2 job: c 12, d 4 ; w2 sec: f 3 ; w2 biz: z 0 (no upvotes, never a champion) ; 2027 job: g 99
  for (const [slug, cat, week, date, votes] of [['a', 'job', 1, W1, 10], ['h', 'job', 1, W1, 10], ['b', 'job', 1, W1, 4], ['c', 'job', 2, W2, 12], ['d', 'job', 2, W2, 4], ['f', 'sec', 2, W2, 3], ['z', 'biz', 2, W2, 0], ['g', 'job', 3, W3, 99]]) {
    addLaunch(db, { slug, name: slug.toUpperCase(), category: cat, launch_week: week, launch_date: date });
    addVotes(slug, votes);
  }
}
const page = async now => (await awardsResponse({ env, now, cache: null })).text();

test('before the year ends the page shows the champions of closed weeks only, and says it is not final', async () => {
  seed();
  const html = await page(MID);
  assert.ok(html.includes('So far') && html.includes('after 1 of 2 Launch Weeks'));
  assert.ok(html.includes('/launch/a/') && html.includes('/launch/h/'));
  assert.ok(!html.includes('/launch/c/'), 'a week still voting does not count');
  assert.ok(!html.includes('<b>Final.</b>'));
});

test('final awards list every week\'s #1 per audience, ties both count, and other years and lower places are left out', async () => {
  seed();
  const html = await page(FINAL);
  assert.ok(html.includes('<b>Final.</b>'));
  for (const s of ['a', 'h', 'c', 'f']) assert.ok(html.includes(`/launch/${s}/`), `${s} is a champion`);
  for (const s of ['b', 'd', 'z', 'g']) assert.ok(!html.includes(`/launch/${s}/`), `${s} is not`);
  assert.ok(html.indexOf('/launch/a/') < html.indexOf('/launch/c/'), 'champions are listed in week order');
  assert.ok(html.includes('Launch Week 2') && html.includes('Tied') && html.includes('<b>4</b> champions'));
  assert.ok(html.includes('<h1>') && html.includes('nobody can pay for a place') && html.includes('not ranked against each other'));
});

test('the award badge exists only once final, and only for a weekly champion', async () => {
  seed();
  const badge = (slug, now) => awardBadgeResponse({ env, params: { file: `${slug}.svg` }, now });
  assert.equal((await badge('a', MID)).status, 404, 'not before the year is final');
  const res = await badge('c', FINAL);
  assert.equal(res.status, 200);
  const svg = await res.text();
  assert.ok(svg.includes('Best of 2026 · OpenOrbia') && svg.includes('Job seekers champion · Week 2'));
  const light = await (await awardBadgeResponse({ env, params: { file: 'c.svg' }, request: new Request('https://x/award-badge/c.svg?theme=light'), now: FINAL })).text();
  assert.ok(light.includes('fill="#ffffff"') && !svg.includes('fill="#ffffff"'), 'a light version for white sites');
  assert.equal((await badge('h', FINAL)).status, 200, 'a tied #1 is a champion');
  for (const s of ['b', 'd', 'z', 'g']) assert.equal((await badge(s, FINAL)).status, 404, s);
  assert.equal((await badge('../x', FINAL)).status, 404);
  assert.equal((await awardBadgeResponse({ env: {}, params: { file: 'a.svg' }, now: FINAL })).status, 503);
  assert.ok(!/<script|on\w+=/i.test(awardBadgeSvg({ category: 'sec', week: 4 })));
});

test('the maker kit offers the award badge to champions once final, and to nobody else', async () => {
  seed();
  const kit = async (slug, now) => (await kitResponse({ env, params: { slug }, now })).text();
  assert.ok(!(await kit('a', MID)).includes('Best of 2026 badge'));
  const won = await kit('f', FINAL);
  assert.ok(won.includes('Best of 2026 badge') && won.includes('/award-badge/f.svg') && won.includes('optional') && won.includes('#1 in Security teams in Launch Week 2') && won.includes('/award-badge/f.svg?theme=light'));
  assert.ok(!(await kit('b', FINAL)).includes('Best of 2026 badge'));
});

test('the page is in the sitemap, has a canonical address, and works with no database', async () => {
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/best-of-2026/</loc>'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/best-of-2026')).headers.get('location'), '/best-of-2026/');
  const res = await awardsResponse({ env: {}, now: MID, cache: null });
  assert.equal(res.status, 200);
  assert.ok(renderAwards({ weeks: [], closed: [], final: false, champions: [], launches: 0 }).includes('appear when the first Launch Week'));
});
