import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkKey, findListed, findSubmitted, findDuplicate } from '../lib/duplicates.js';
import { TOOLS } from '../public/assets/tools.js';
import data from '../data/launches.json' with { type: 'json' };
import { createDb } from './helpers/d1.js';

const submit = (db, url, status = 'new', created = '2026-12-20 10:00:00') => db.prepare(
  "INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level, status, created_at) VALUES ('t', ?, 'm', 'm@x.com', '', '', '', 'no', '', 'none', ?, ?)"
).bind(url, status, created).run();

test('linkKey: GitHub repos by owner/repo; sites by host and path, without www, slash, query or case', () => {
  assert.equal(linkKey('https://github.com/Owner/Repo.git/tree/main?x=1').key, 'gh:owner/repo');
  assert.equal(linkKey('https://www.Example.com/').key, 'example.com');
  assert.equal(linkKey('https://example.com/Tools/One/?ref=ph#top').key, 'example.com/tools/one');
  assert.equal(linkKey('https://github.com/owner'), null, 'a GitHub profile is not a tool');
  assert.equal(linkKey('not a link'), null);
  assert.equal(linkKey('javascript:alert(1)'), null);
});

test('findListed: a tool on /tools/ is found by its repo, whatever the spelling of the link', () => {
  const t = TOOLS.find(x => x.repo && !x.repo.startsWith('web:'));
  const hit = findListed(`https://www.github.com/${t.repo.toUpperCase()}/`);
  assert.deepEqual(hit, { name: t.name, href: `/tool/${t.slug}/`, where: 'tools' });
});

test('findListed: a listed site at its root matches its other pages; a page deep in a shared host matches only itself', () => {
  const root = TOOLS.find(t => t.website && linkKey(t.website) && linkKey(t.website).root && !t.github && t.repo.startsWith('web:'));
  assert.equal(findListed(`${root.website.replace(/\/$/, '')}/pricing`).name, root.name);
  const deep = TOOLS.find(t => t.website && linkKey(t.website) && !linkKey(t.website).root && linkKey(t.website).host !== 'github.com');
  assert.equal(findListed(deep.website).name, deep.name);
  const other = findListed(`https://${linkKey(deep.website).host}/some-other-tool-nobody-lists`);
  assert.notEqual(other && other.name, deep.name);
});

test('findListed: a Launch Week tool is found and points to its launch page', () => {
  const l = data.launches.find(x => x.repo_url && /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(x.repo_url) && !TOOLS.some(t => linkKey(`https://github.com/${t.repo}`)?.key === linkKey(x.repo_url).key));
  const hit = findListed(l.repo_url);
  assert.equal(hit.name, l.name);
  assert.equal(hit.where, 'launch');
  assert.match(hit.href, /^\/(launch|tool)\//);
});

test('findListed: a new link is not a duplicate', () => {
  assert.equal(findListed('https://github.com/nobody-here/brand-new-tool-2027'), null);
  assert.equal(findListed('https://brand-new-tool-2027.example'), null);
});

test('findSubmitted: an undecided submission with the same link is found, with its date; decided ones are not', async () => {
  const db = createDb();
  await submit(db, 'https://github.com/sam/orbit-notes');
  await submit(db, 'https://rejected.example', 'rejected');
  await submit(db, 'https://orbit.example.com/', 'checking', '2026-12-24 09:00:00');
  assert.deepEqual(await findSubmitted(db, 'https://github.com/Sam/Orbit-Notes/'), { date: '2026-12-20' });
  assert.deepEqual(await findSubmitted(db, 'https://www.orbit.example.com/pricing'), { date: '2026-12-24' });
  assert.equal(await findSubmitted(db, 'https://rejected.example'), null);
  assert.equal(await findSubmitted(db, 'https://github.com/sam/other-tool'), null);
});

test('findSubmitted: a database that cannot be read means no warning, never an error', async () => {
  const broken = { prepare: () => { throw new Error('D1 limit'); } };
  assert.equal(await findSubmitted(broken, 'https://orbit.example.com'), null);
  const t = TOOLS[0];
  assert.deepEqual(await findDuplicate(broken, `https://github.com/${t.repo}`), { listed: { name: t.name, href: `/tool/${t.slug}/`, where: 'tools' }, submitted: null });
});
