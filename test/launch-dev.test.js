// Developers (dev) as a fourth Launch Week audience, and the migration that lets the live launches table accept it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS } from '../lib/migrations.js';
import { CATEGORIES, validateLaunches } from '../lib/launch-data.js';
import { CATEGORIES as LIST_CATEGORIES } from '../public/assets/tools.js';
import { categoryName, CATEGORY_COLORS } from '../lib/html.js';
import { rankByCategory } from '../lib/results.js';
import { winnerBadgeSvg } from '../lib/winners.js';
import { launchFor, launchItems } from '../lib/feeds.js';
import { CATEGORIES as SUBMIT_CATEGORIES } from '../lib/forms.js';
import { AUDIENCES as EMBED_AUDIENCES } from '../lib/embed.js';
import { createDb, addLaunch } from './helpers/d1.js';

const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const MIGRATION = MIGRATIONS.find(m => /allows dev/.test(m.name));

// ---- the audiences ----

test('Launch Week has four audiences; the Launch List keeps its three categories', () => {
  assert.deepEqual(CATEGORIES, { biz: 'Small businesses', job: 'Job seekers', sec: 'Security teams', dev: 'Developers' });
  assert.deepEqual(LIST_CATEGORIES, { biz: 'Small businesses', job: 'Job seekers', sec: 'Security teams' });
  assert.deepEqual(EMBED_AUDIENCES, ['biz', 'job', 'sec']);   // the widgets list Launch List tools, which have no dev category
  assert.equal(categoryName('dev'), 'Developers');
  assert.ok(CATEGORY_COLORS.dev);
  assert.equal(SUBMIT_CATEGORIES.dev, 'Developers');
});

test('a dev launch validates; an unknown category lists every key', () => {
  const launch = { slug: 'dev-tool', name: 'Dev Tool', tagline: 'A tool', description: 'A tool for developers.', category: 'dev', repo_url: 'https://github.com/a/b',
    maker_name: 'M', maker_links: [], maker_story: 'Story.', license: 'MIT', launch_week: 4, launch_date: '2026-12-14', screenshots: [] };
  const ok = validateLaunches({ launches: [launch] });
  assert.deepEqual(ok.errors, []);
  const bad = validateLaunches({ launches: [{ ...launch, category: 'ops' }] });
  assert.ok(JSON.stringify(bad).includes('must be one of: biz, job, sec, dev'), JSON.stringify(bad));
});

test('results and winners: Developers ranks on its own, after the other three', () => {
  const l = (slug, category, votes) => ({ slug, name: slug, category, votes });
  const groups = rankByCategory([l('d1', 'dev', 3), l('s1', 'sec', 1), l('b1', 'biz', 2), l('j1', 'job', 0), l('d2', 'dev', 5)]);
  assert.deepEqual(groups.map(g => g.category), ['biz', 'job', 'sec', 'dev']);
  assert.deepEqual(groups[3].entries.map(e => [e.launch.slug, e.rank]), [['d2', 1], ['d1', 2]]);
  assert.match(winnerBadgeSvg({ rank: 1, tied: false, category: 'dev', week: 3 }), /Developers/);
  // a past week without dev launches groups exactly as before
  assert.deepEqual(rankByCategory([l('s1', 'sec', 1), l('b1', 'biz', 2)]).map(g => g.category), ['biz', 'sec']);
});

test('the launches feed takes ?for=dev and tags dev launches', () => {
  assert.equal(launchFor('?for=dev'), 'dev');
  assert.equal(launchFor('?for=research'), '');
  const rows = [{ slug: 'a', name: 'A', tagline: 't', category: 'dev', license: 'MIT', launch_date: '2026-11-23', facts: '{}' },
    { slug: 'b', name: 'B', tagline: 't', category: 'sec', license: 'MIT', launch_date: '2026-11-23', facts: '{}' }];
  const items = launchItems(rows, Date.parse('2026-12-01T00:00:00Z'), '?for=dev');
  assert.deepEqual(items.map(i => i.title), ['A']);
  assert.ok(items[0].tags.includes('Developers'));
});

// ---- the migration ----

const migrate = d => {
  let ran = 0;
  for (const m of MIGRATIONS) if (d.prepare(m.applied).get().n === 0) { d.exec(m.sql); ran++; assert.equal(d.prepare(m.applied).get().n, 1, m.name); }
  return ran;
};
// a live database as it is today: every table from schema.sql, but launches with the old CHECK
function liveDb() {
  const d = new DatabaseSync(':memory:');
  const old = schema.replace(/CHECK \(category IN \('biz','job','sec','dev'\)\),[^\n]*/, "CHECK (category IN ('biz','job','sec')),");
  assert.notEqual(old, schema);
  d.exec(old);
  return d;
}
const snapshot = d => ({
  launches: d.prepare('SELECT * FROM launches ORDER BY slug').all().map(r => ({ ...r })),
  votes: d.prepare('SELECT * FROM votes ORDER BY launch_slug, voter_hash').all().map(r => ({ ...r })),
  adjustments: d.prepare('SELECT * FROM vote_adjustments ORDER BY id').all().map(r => ({ ...r })),
});
const fill = d => {
  const ins = d.prepare(`INSERT INTO launches (slug, name, tagline, description, category, repo_url, website_url, logo_url, screenshots, video_url, maker_name, maker_links, maker_story, license, launch_week, launch_date, facts)
    VALUES (?, ?, 't', 'd', ?, 'https://github.com/a/b', NULL, NULL, '[{"src":"/x.png","alt":"x"}]', NULL, 'Maker', '[]', 'Story', 'MIT', ?, ?, '{"freeTier":"Free"}')`);
  const launches = [['alpha', 'Alpha', 'biz', 1, '2026-11-16'], ['beta', 'Beta', 'job', 1, '2026-11-16'], ['gamma', 'Gamma', 'sec', 2, '2026-11-23'], ['delta', 'Delta', 'biz', 2, '2026-11-23'], ['quiet', 'Quiet', 'sec', 2, '2026-11-23']];
  for (const l of launches) ins.run(...l);
  const vote = d.prepare('INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES (?, ?, ?)');
  let n = 0;
  for (const [slug, count] of [['alpha', 7], ['beta', 3], ['gamma', 11], ['delta', 2]]) for (let i = 0; i < count; i++) vote.run(slug, `h${n++}`, `2026-11-2${i % 9} 10:00:0${i % 10}`);
  d.exec("INSERT INTO vote_adjustments (launch_slug, delta, reason, admin_email) VALUES ('gamma', -1, 'duplicate vote found', 'admin@example.test')");
  return n;
};
const ranked = d => rankByCategory(d.prepare('SELECT l.*, (SELECT COUNT(*) FROM votes v WHERE v.launch_slug = l.slug) AS votes FROM launches l').all().map(r => ({ ...r })));

test('the dev migration: pending on the live table, already applied on a fresh database', () => {
  assert.ok(MIGRATION);
  assert.equal(MIGRATIONS.at(-1), MIGRATION);                   // runs after every earlier migration (facts exists by then)
  assert.equal(liveDb().prepare(MIGRATION.applied).get().n, 0);
  assert.equal(createDb().rows(MIGRATION.applied)[0].n, 1);
  assert.equal(new DatabaseSync(':memory:').prepare(MIGRATION.applied).get().n, 1);   // no launches table: schema.sql creates it
});

test('the dev migration keeps every launch and every vote, with foreign keys enforced as on D1', () => {
  const d = liveDb();
  assert.equal(d.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);   // the cascade that would delete votes is live here
  const votes = fill(d);
  assert.throws(() => d.exec("INSERT INTO launches (slug, name, tagline, description, category, maker_name, license, launch_week, launch_date) VALUES ('x', 'X', 't', 'd', 'dev', 'm', 'MIT', 3, '2026-12-07')"), /CHECK/);
  const before = snapshot(d), resultsBefore = ranked(d);
  assert.equal(before.launches.length, 5);
  assert.equal(before.votes.length, votes);

  assert.equal(migrate(d), 1);
  assert.deepEqual(snapshot(d), before);                              // no row, vote or adjustment lost or changed
  assert.deepEqual(ranked(d), resultsBefore);                         // past weeks' results are the same

  // the tables match a fresh schema.sql: columns, foreign key, indexes; and nothing left over
  const fresh = new DatabaseSync(':memory:'); fresh.exec(schema);
  const cols = (db, t) => db.prepare(`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${t}') ORDER BY cid`).all().map(r => ({ ...r }));
  const fks = db => db.prepare("SELECT \"table\", \"from\", \"to\", on_delete FROM pragma_foreign_key_list('votes')").all().map(r => ({ ...r }));
  const indexes = db => db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name IN ('launches', 'votes') ORDER BY name").all().map(r => r.name);
  for (const t of ['launches', 'votes']) assert.deepEqual(cols(d, t), cols(fresh, t), t);
  assert.deepEqual(fks(d), [{ table: 'launches', from: 'launch_slug', to: 'slug', on_delete: 'CASCADE' }]);
  assert.deepEqual(fks(d), fks(fresh));
  assert.deepEqual(indexes(d), indexes(fresh));
  assert.ok(indexes(d).includes('idx_launches_week'));
  assert.deepEqual(d.prepare("SELECT name FROM sqlite_master WHERE name LIKE '%new%'").all(), []);
  assert.deepEqual(d.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(d.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');

  // dev is accepted, anything else still is not, and votes still follow their launch
  d.exec("INSERT INTO launches (slug, name, tagline, description, category, maker_name, license, launch_week, launch_date) VALUES ('devtool', 'Dev', 't', 'd', 'dev', 'm', 'MIT', 3, '2026-12-07')");
  d.exec("INSERT INTO votes (launch_slug, voter_hash) VALUES ('devtool', 'z')");
  assert.throws(() => d.exec("INSERT INTO launches (slug, name, tagline, description, category, maker_name, license, launch_week, launch_date) VALUES ('y', 'Y', 't', 'd', 'ops', 'm', 'MIT', 3, '2026-12-07')"), /CHECK/);
  assert.throws(() => d.exec("INSERT INTO votes (launch_slug, voter_hash) VALUES ('nope', 'z')"), /FOREIGN KEY/);
  d.exec("DELETE FROM launches WHERE slug = 'devtool'");
  assert.equal(d.prepare("SELECT COUNT(*) AS n FROM votes WHERE launch_slug = 'devtool'").get().n, 0);
  assert.equal(d.prepare('SELECT COUNT(*) AS n FROM votes').get().n, votes);

  assert.equal(migrate(d), 0);                                        // running it again changes nothing
  assert.deepEqual(snapshot(d), before);
});

test('a database made from schema.sql (the D1 stand-in) takes dev launches and their votes', async () => {
  const d1 = createDb();
  addLaunch(d1, { slug: 'old-one', category: 'sec' });
  addLaunch(d1, { slug: 'new-dev', category: 'dev', launch_week: 3, launch_date: '2026-12-07' });
  await d1.prepare('INSERT INTO votes (launch_slug, voter_hash) VALUES (?, ?)').bind('new-dev', 'v1').run();
  assert.deepEqual(d1.rows('SELECT slug, category FROM launches ORDER BY slug').map(r => ({ ...r })), [{ slug: 'new-dev', category: 'dev' }, { slug: 'old-one', category: 'sec' }]);
  assert.equal(d1.rows('SELECT COUNT(*) AS n FROM votes')[0].n, 1);
});

test('the dev migration only rebuilds launches and votes, copying before it drops', () => {
  const steps = MIGRATION.sql.split('; ');
  const at = re => steps.findIndex(s => re.test(s));
  assert.ok(at(/^INSERT INTO launches_new/) < at(/^DROP TABLE launches$/));
  assert.ok(at(/^INSERT INTO votes_new/) < at(/^DROP TABLE votes$/));
  assert.ok(at(/^DROP TABLE votes$/) < at(/^DROP TABLE launches$/));   // child first, so no cascade can reach the votes
  for (const s of steps) assert.ok(!/^(DELETE|UPDATE)\b/i.test(s), s);   // no row is deleted or changed (ON DELETE CASCADE is the foreign key)
  assert.deepEqual(steps.filter(s => /^DROP/.test(s)), ['DROP TABLE votes', 'DROP TABLE launches']);
});
