// Homepage "Launch Week N winners" (/api/winners, lib/home-winners.js, public/assets/winners.js) and the "Next launches in" countdown
// (public/assets/local-time.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { topOfEachCategory, winnersApiResponse, MAX_TIED } from '../lib/home-winners.js';
import { launchClosesAt } from '../lib/time.js';
import { asset } from '../lib/asset-versions.js';
import { createDb, addLaunch } from './helpers/d1.js';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = file('public/index.html');
const L = (slug, category, votes) => ({ slug, name: slug.toUpperCase(), tagline: `${slug} tagline`, category, votes });

test('top of each category: ties share #1, no upvotes is no winner, at most three names then "and N more"', () => {
  const out = topOfEachCategory([L('a', 'job', 5), L('b', 'job', 5), L('c', 'job', 2), L('d', 'sec', 0), L('e', 'sec', 0), L('f', 'biz', 9),
    L('g', 'biz', 1), ...['h', 'i', 'j', 'k', 'l'].map(s => L(s, 'productivity', 4))]);
  const by = Object.fromEntries(out.map(c => [c.category, c]));
  assert.deepEqual(by.job.launches.map(l => l.slug), ['a', 'b']);
  assert.equal(by.job.tied, true);
  assert.deepEqual(by.biz.launches.map(l => l.slug), ['f']);
  assert.equal(by.biz.tied, false);
  assert.ok(!by.sec, 'nobody voted: no winner');
  assert.equal(by.productivity.launches.length, MAX_TIED);
  assert.equal(by.productivity.more, 2);
});

test('/api/winners: nothing before a week closes; after it, the latest closed week\'s #1 per category', async () => {
  const db = createDb();
  addLaunch(db, { slug: 'w1-a', name: 'W1 A', category: 'job', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'w1-b', name: 'W1 B', category: 'job', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'w2-a', name: 'W2 A', category: 'job', launch_week: 2, launch_date: '2026-11-30' });
  for (const [slug, n] of [['w1-a', 3], ['w1-b', 1], ['w2-a', 7]]) for (let i = 0; i < n; i++) db.sql(`INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('${slug}', 'v${slug}${i}', 'x')`);
  const get = async now => (await winnersApiResponse({ env: { DB: db }, now })).json();

  assert.deepEqual(await get(launchClosesAt('2026-11-23') - 1), { ok: true, week: null, categories: [] });
  const after = await get(launchClosesAt('2026-11-23'));
  assert.equal(after.week, 1, 'week 2 is live, so the latest closed week is 1');
  assert.equal(after.results_url, '/launches/week-1/results/');
  assert.deepEqual(after.categories.map(c => [c.category, c.launches.map(l => [l.slug, l.votes])]), [['job', [['w1-a', 3]]]]);
  assert.equal((await get(launchClosesAt('2026-11-30'))).week, 2);
  const res = await winnersApiResponse({ env: {}, now: Date.now() });
  assert.equal(res.status, 503);
});

// ---- the homepage section, rendered by winners.js against a small fake DOM ----
class El {
  constructor(tag) { this.tagName = tag; this.children = []; this.hidden = false; this._t = ''; this.className = ''; this.href = ''; this.id = ''; }
  get textContent() { return this.children.length ? this.children.map(c => (typeof c === 'string' ? c : c.textContent)).join('') : this._t; }
  set textContent(v) { this.children = []; this._t = String(v); }
  append(...n) { this.children.push(...n); }
  replaceChildren(...n) { this.children = [...n]; }
}
async function runWinners(answer) {
  const ids = { winners: new El('section'), 'winners-list': new El('ol'), 'winners-h': new El('h2'), 'winners-results': new El('a') };
  ids.winners.hidden = true;
  ids['winners-h'].textContent = 'Launch Week winners';
  const document = { getElementById: id => ids[id] || null, createElement: t => new El(t), createTextNode: t => { const n = new El('#text'); n.textContent = t; return n; } };
  vm.runInNewContext(file('public/assets/winners.js'), { document, fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(answer) }), Number, encodeURIComponent });
  await new Promise(r => setTimeout(r, 10));
  return ids;
}

test('the homepage section: hidden with no closed week; filled from /api/winners once there is one', async () => {
  for (const answer of [{ ok: true, week: null, categories: [] }, { ok: false }, null]) assert.equal((await runWinners(answer)).winners.hidden, true, JSON.stringify(answer));
  const r = await runWinners({ ok: true, week: 1, results_url: '/launches/week-1/results/', categories: [
    { category: 'job', category_name: 'Job seekers', tied: true, more: 1, launches: [{ slug: 'a', name: 'Abhyas', votes: 12 }, { slug: 'b', name: 'Beta', votes: 12 }] },
    { category: 'sec', category_name: 'Security teams', tied: false, more: 0, launches: [{ slug: 'c', name: 'Gamma', votes: 1 }] }] });
  assert.equal(r.winners.hidden, false);
  assert.equal(r['winners-h'].textContent, 'Launch Week 1 winners');
  const rows = r['winners-list'].children.map(li => li.textContent);
  assert.deepEqual(rows, ['Tied #1 · Job seekersAbhyas, Beta and 1 more12 upvotes', '#1 · Security teamsGamma1 upvote']);
  assert.equal(r['winners-list'].children[0].children[1].children[0].href, '/launch/a/');
  assert.equal(r['winners-results'].href, '/launches/week-1/results/');
});

test('the homepage markup: no winners block or script (removed from the homepage 2026-11-30), local-time.js stays', () => {
  assert.ok(!home.includes('id="winners"') && !home.includes('winners.js'));
  // 2026-12-27 declutter: no #next-launch line on the homepage; the header pill and Next week's launches already count down to it
  assert.ok(!home.includes('id="next-launch"'));
  assert.ok(home.includes(`<script src="${asset('local-time.js')}" defer></script>`));
  const js = file('public/assets/winners.js');
  assert.ok(!js.includes('innerHTML') && js.includes("fetch('/api/winners'"), 'the script itself is kept, for any page that shows winners');
});

// ---- the countdown ----
function runCountdown(now) {
  const next = { hidden: true, textContent: '' };
  const intervals = [];
  class FakeDate extends Date { static now() { return now; } }
  const metas = { 'meta[name="openorbia-launch-zone"]': { content: 'America/Chicago' }, 'meta[name="openorbia-launch-time"]': { content: '12:00 AM Central' } };
  const document = { getElementById: id => (id === 'next-launch' ? next : null), querySelector: s => metas[s] || null };
  vm.runInNewContext(file('public/assets/local-time.js'), { document, Intl, Date: FakeDate, Math, Number, Object, setInterval: fn => { intervals.push(fn); return 1; }, clearInterval() {} });
  return { next, intervals };
}

test('countdown: the time left until the next Monday 12:00 AM on the launch clock, for every visitor, ticking each minute', () => {
  const wed = runCountdown(Date.parse('2026-11-25T18:00:00Z'));   // Wed noon Central -> Mon Nov 30 06:00 UTC
  assert.equal(wed.next.hidden, false);
  assert.equal(wed.next.textContent, 'Next launches in 4d 12h, Monday at 12:00 AM Central.');
  assert.equal(wed.intervals.length, 1);
  assert.equal(runCountdown(Date.parse('2026-11-30T03:25:00Z')).next.textContent, 'Next launches in 2h 35m, Monday at 12:00 AM Central.');
  assert.equal(runCountdown(Date.parse('2026-11-30T05:59:30Z')).next.textContent, 'Next launches in less than a minute, Monday at 12:00 AM Central.');
  // just after the opening it counts to the following Monday, never to a time that has passed
  assert.equal(runCountdown(Date.parse('2026-11-30T06:01:00Z')).next.textContent, 'Next launches in 6d 23h, Monday at 12:00 AM Central.');
});
