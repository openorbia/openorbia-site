// The live badge (lib/live-badge.js): launch date, then live rank and upvotes, then the final result
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launchOpensAt, launchClosesAt, lineupAnnouncedAt } from '../lib/time.js';
import { liveState, liveBadgeSvg, liveBadgeResponse, liveSnippets, liveWidth, CACHE } from '../lib/live-badge.js';
import { kitResponse } from '../lib/launch-kit.js';
import { renderMakers } from '../lib/makers.js';
import { createDb, addLaunch } from './helpers/d1.js';

let db, env;
beforeEach(() => { db = createDb(); env = { DB: db }; });
const addVotes = (slug, n) => { for (let i = 0; i < n; i++) db.sql(`INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('${slug}', 'v${slug}${i}', 'x')`); };
const DATE = '2026-11-23';
const BEFORE = lineupAnnouncedAt(DATE) - 60e3, SOON = lineupAnnouncedAt(DATE) + 60e3;
const LIVE = launchOpensAt(DATE) + 3600e3, DONE = launchClosesAt(DATE) + 60e3;
const req = q => ({ request: new Request(`https://www.openorbia.com/live-badge/a.svg${q || ''}`) });

function seed() {
  for (const [slug, cat, votes] of [['a', 'job', 10], ['b', 'job', 7], ['c', 'job', 7], ['d', 'job', 1], ['e', 'sec', 0]]) {
    addLaunch(db, { slug, name: slug.toUpperCase(), category: cat, launch_week: 1, launch_date: DATE });
    addVotes(slug, votes);
  }
}
const get = async (file, now, q) => liveBadgeResponse({ env, params: { file }, now, ...req(q) });

test('the badge follows the week: hidden before the lineup, a date, then live rank and upvotes, then the final result', async () => {
  seed();
  assert.equal((await get('a.svg', BEFORE)).status, 404, 'never before the lineup is announced');
  const soon = await get('a.svg', SOON);
  assert.equal(soon.status, 200);
  assert.match(await soon.text(), /Launching Mon, Nov 23/);
  assert.equal(soon.headers.get('cache-control'), CACHE.soon);
  const live = await get('c.svg', LIVE);
  const svg = await live.text();
  assert.ok(svg.includes('#2 (tie) in Job seekers') && svg.includes('Live now · 7 upvotes · Launch Week 1'), svg);
  assert.ok(svg.includes('<animate'), 'a pulsing dot while live');
  assert.equal(live.headers.get('cache-control'), CACHE.live);
  assert.match(live.headers.get('content-type'), /^image\/svg\+xml/);
  const done = await (await get('a.svg', DONE)).text();
  assert.ok(done.includes('#1 in Job seekers') && done.includes('Final · 10 upvotes') && !done.includes('<animate'));
  assert.ok((await (await get('e.svg', LIVE)).text()).includes('0 upvotes'));
  assert.ok((await (await get('d.svg', DONE)).text()).includes('#4 in Job seekers · OpenOrbia'), 'a 4th place shows its rank, without a medal');
});

test('bad names, unknown launches and a missing database are refused; ?theme=light changes only the colours', async () => {
  seed();
  for (const f of ['nope.svg', '../a.svg', 'a.png', 'A.svg', '']) assert.equal((await get(f, LIVE)).status, 404, f);
  assert.equal((await liveBadgeResponse({ env: {}, params: { file: 'a.svg' }, now: LIVE, ...req() })).status, 503);
  const light = await (await get('a.svg', LIVE, '?theme=light')).text();
  assert.ok(light.includes('fill="#ffffff"') && light.includes('#1 in Job seekers'));
});

test('the SVG is escaped, needs nothing from outside, never asks for upvotes, and is wide enough for its text', () => {
  const st = liveState({ slug: 'x', name: 'X', category: 'job', launch_week: 9, launch_date: DATE, votes: 0 }, [{ slug: 'x', name: '<b>', category: 'job', votes: 1234 }], LIVE);
  const svg = liveBadgeSvg(st);
  assert.ok(svg.includes('1,234 upvotes'));
  assert.ok(!/<script|on\w+=|href=|https?:\/\/(?!www\.w3\.org)/i.test(svg));
  assert.ok(!/vote for|upvote us|please upvote/i.test(svg));
  assert.ok(liveWidth(st) >= 56 + st.sub.length * 6);
  const s = liveSnippets('x');
  assert.equal(s.markdown, '[![OpenOrbia Launch Week badge with live rank and upvotes](https://www.openorbia.com/live-badge/x.svg)](https://www.openorbia.com/launch/x/)');
  assert.ok(liveSnippets('x', 'light').html.includes('x.svg?theme=light'));
});

test('the maker kit offers the live badge from the lineup announcement, and /makers/ explains it', async () => {
  seed();
  const kit = async now => (await kitResponse({ env, params: { slug: 'a' }, now })).text();
  assert.ok(!(await kit(BEFORE)).includes('Live badge'));
  const html = await kit(SOON);
  assert.ok(html.includes('Live badge') && html.includes('/live-badge/a.svg') && html.includes('/live-badge/a.svg?theme=light'));
  assert.ok(renderMakers().includes('Live badge'));
  // it comes right after the launch link, before the ready-to-post text, and asks for it before launch day (2026-12-29)
  assert.ok(html.indexOf('id="kit-live-h"') > html.indexOf('id="kit-link-h"') && html.indexOf('id="kit-live-h"') < html.indexOf('id="kit-posts-h"'));
  assert.ok(html.includes('before launch day'));
});
