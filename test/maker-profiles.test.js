// Maker profiles and the maker badge (lib/maker-profiles.js, lib/maker-handle.js)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launchClosesAt, launchOpensAt, lineupAnnouncedAt } from '../lib/time.js';
import { makerHandle, makerSlugs, makerProfileResponse, makerBadgeResponse, makerBadgeSvg, makerList } from '../lib/maker-profiles.js';
import { sitemapXml } from '../lib/seo.js';
import { canonicalRedirect } from '../lib/security-headers.js';
import { kitResponse } from '../lib/launch-kit.js';
import { createDb, addLaunch } from './helpers/d1.js';

let db, env;
beforeEach(() => { db = createDb(); env = { DB: db }; });
const addVotes = (slug, n) => { for (let i = 0; i < n; i++) db.sql(`INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('${slug}', 'v${slug}${i}', 'x')`); };
const D1 = '2026-11-23', D2 = '2026-12-21', D3 = '2027-02-01';
const NOW = launchClosesAt(D2) + 60e3;   // weeks 1 and 2 closed, week 3 not announced yet

// Ada Labs: a (#1 of 2 in w1), b (2nd of 2 in w2... with votes) ; c (w3, not announced) ; Solo: s (w1, 0 votes)
const DATA = [
  { slug: 'a', name: 'Alpha', maker_name: 'Ada Labs', launch_week: 1, launch_date: D1, category: 'job', maker_links: [{ label: 'GitHub', url: 'https://github.com/ada' }], maker_story: 'We build tools.' },
  { slug: 'b', name: 'Beta', maker_name: 'Ada Labs', launch_week: 2, launch_date: D2, category: 'job', maker_links: [], maker_story: '' },
  { slug: 'c', name: 'Gamma', maker_name: 'Ada Labs', launch_week: 3, launch_date: D3, category: 'job', maker_links: [], maker_story: '' },
  { slug: 's', name: 'Solo Tool', maker_name: 'Sölo Maker!', launch_week: 1, launch_date: D1, category: 'job', maker_links: [], maker_story: '' },
  { slug: 'x', name: 'Sample', maker_name: 'Ada Labs', launch_week: 1, launch_date: D1, category: 'job', sample: true },
];
function seed() {
  for (const l of DATA.filter(l => !l.sample)) addLaunch(db, { ...l, maker_links: JSON.stringify(l.maker_links), tagline: `${l.name} tagline` });
  addVotes('a', 5); addVotes('s', 0); addVotes('b', 3);
}
const profile = async (handle, now = NOW) => makerProfileResponse({ env, params: { handle }, now, launches: DATA });

test('handles come from the maker name: lowercase, accents dropped, hyphens, nothing unsafe', () => {
  assert.equal(makerHandle('Zackriya Solutions'), 'zackriya-solutions');
  assert.equal(makerHandle('Sölo Maker!'), 'solo-maker');
  assert.equal(makerHandle('n8n - Workflow Automation'), 'n8n-workflow-automation');
  assert.equal(makerHandle('!!!'), null);
  assert.equal(makerHandle('x'.repeat(80)).length, 48);
  assert.deepEqual(makerSlugs('ada-labs', NOW, DATA), ['a', 'b'], 'not-yet-announced launches and samples are left out');
  assert.ok(makerSlugs('ada-labs', lineupAnnouncedAt(D3), DATA).includes('c'), 'a launch joins once its lineup is announced');
});

test('a profile lists the maker\'s launches newest first with each final result, their links and story', async () => {
  seed();
  const res = await profile('ada-labs');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<h1>Ada Labs</h1>') && html.includes('href="https://github.com/ada"') && html.includes('We build tools.'));
  assert.ok(html.indexOf('/launch/b/') < html.indexOf('/launch/a/'), 'newest first');
  assert.ok(html.includes('#1 in Job seekers, Launch Week 1') && html.includes('#1 in Job seekers, Launch Week 2'));
  assert.ok(!html.includes('/launch/c/') && !html.includes('Sample'));
  assert.ok(html.includes('/maker-badge/ada-labs.svg') && html.includes('optional'));
  assert.ok(!html.includes('noindex'), 'two launches: indexable');
});

test('a single launch with no top 3 place and no story is noindex; unknown handles are a 404', async () => {
  seed();
  const html = await (await profile('solo-maker')).text();
  assert.ok(html.includes('Launched in Launch Week 1') && html.includes('noindex'));
  assert.equal((await profile('nobody')).status, 404);
  assert.equal((await profile('../etc')).status, 404);
  assert.equal((await makerProfileResponse({ env: {}, params: { handle: 'ada-labs' }, now: NOW, launches: DATA })).status, 503);
});

test('a live launch says so, and an upcoming one shows its launch day', async () => {
  seed();
  const live = await (await profile('ada-labs', launchOpensAt(D2) + 60e3)).text();
  assert.ok(live.includes('Live now in Launch Week 2'));
  const soon = await (await profile('ada-labs', lineupAnnouncedAt(D2) + 60e3)).text();
  assert.ok(soon.includes('Launching '));
});

test('the maker badge counts launches and top 3 finishes and escapes the name', async () => {
  seed();
  const res = await makerBadgeResponse({ env, params: { file: 'ada-labs.svg' }, now: NOW, launches: DATA });
  assert.equal(res.status, 200);
  const svg = await res.text();
  assert.ok(svg.includes('Maker on OpenOrbia') && svg.includes('2 launches · 2 top 3 finishes'));
  assert.equal((await makerBadgeResponse({ env, params: { file: 'nobody.svg' }, now: NOW, launches: DATA })).status, 404);
  assert.ok(!/<script/i.test(makerBadgeSvg({ name: '<script>', launches: 1, podiums: 0 })));
});

test('the address keeps its slash, the sitemap lists profiles it is given, and the kit links the profile', async () => {
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/maker/ada-labs')).headers.get('location'), '/maker/ada-labs/');
  assert.ok(sitemapXml([], [], ['ada-labs']).includes('<loc>https://www.openorbia.com/maker/ada-labs/</loc>'));
  assert.ok(makerList(NOW, DATA).find(m => m.handle === 'ada-labs').count === 2);
  seed();
  const kit = await (await kitResponse({ env, params: { slug: 'a' }, now: NOW, launches: DATA })).text();
  assert.ok(kit.includes('Your maker profile') && kit.includes('/maker-badge/ada-labs.svg'));
});

test('two links with the same label are told apart by their address', async () => {
  seed();
  db.sql("UPDATE launches SET maker_links = '[{\"label\":\"GitHub\",\"url\":\"https://github.com/ada-two\"}]' WHERE slug = 'b'");
  const html = await (await profile('ada-labs')).text();
  assert.ok(html.includes('>GitHub: ada ↗<') && html.includes('>GitHub: ada-two ↗<'), 'both GitHub links named');
});

// Monthly SEO check, 2027-01-01: upcoming launch pages linked to /maker/<handle>/ before the profile existed (80 links were 404s)
import { hasProfile as _hasProfile } from '../lib/maker-handle.js';
test('hasProfile is false until one of the maker\'s lineups is announced', () => {
  const ls = [{ slug: 'x', name: 'X', maker_name: 'Future Maker', launch_date: '2030-06-03' }];
  assert.equal(_hasProfile('Future Maker', Date.parse('2027-01-01T00:00:00Z'), ls), false);
  assert.equal(_hasProfile('Future Maker', Date.parse('2030-06-10T00:00:00Z'), ls), true);
  assert.equal(_hasProfile('', Date.now(), ls), false);
});

test('an upcoming launch whose lineup is not announced yet links no maker profile (it would be a 404)', async () => {
  seed();
  const kit = await (await kitResponse({ env, params: { slug: 'a' }, now: NOW, launches: [] })).text();
  assert.ok(!kit.includes('Your maker profile'));
});
