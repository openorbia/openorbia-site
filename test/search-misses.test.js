import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanTerm, isBot, recordMiss, missList, KEEP_DAYS } from '../lib/search-misses.js';
import { toolsResults, toolsPageResponse } from '../lib/tools-page.js';
import { MIGRATIONS } from '../lib/migrations.js';

const NOW = Date.parse('2026-12-28T18:00:00Z');
const req = (q, ua = 'Mozilla/5.0 (Macintosh) Safari/605') => new Request(`https://www.openorbia.com/tools/?q=${encodeURIComponent(q)}`, { headers: { 'user-agent': ua } });

// a tiny D1 stand-in that remembers statements
function fakeDb({ fail } = {}) {
  const calls = [];
  const prepare = sql => ({ sql, args: [], bind(...a) { this.args = a; return this; }, async all() { return { results: [] }; } });
  return { calls, prepare, async batch(stmts) { if (fail) throw new Error(fail); calls.push(...stmts.map(s => [s.sql, s.args])); return []; } };
}

test('the words are kept only when they look like a task, never like personal details', () => {
  assert.equal(cleanTerm('  Remove   BACKGROUND  from photos '), 'remove background from photos');
  for (const q of ['me@example.com', 'https://x.io', 'www.site', 'call 5551234567', 'acme.com tool', '']) assert.equal(cleanTerm(q), '', q);
  assert.equal(cleanTerm('a'.repeat(200)).length, 80);
});

test('crawlers are skipped', () => {
  assert.equal(isBot(req('x', 'Googlebot/2.1')), true);
  assert.equal(isBot(req('x', 'curl/8')), true);
  assert.equal(isBot(req('x')), false);
});

test('recording: one upsert per term and day; old rows are deleted now and then; a missing table is silent', async () => {
  const db = fakeDb();
  assert.equal(await recordMiss(db, 'transcribe podcast', 'none', NOW, () => 0.5), true);
  assert.equal(db.calls.length, 1);
  assert.match(db.calls[0][0], /^INSERT INTO search_misses \(term, day, kind, count\) VALUES \(\?, \?, \?, 1\) ON CONFLICT\(term, day\) DO UPDATE SET count = count \+ 1/);
  assert.deepEqual(db.calls[0][1], ['transcribe podcast', '2026-12-28', 'none']);
  await recordMiss(db, 'x', 'close', NOW, () => 0.001);
  assert.match(db.calls.at(-1)[0], /^DELETE FROM search_misses WHERE day < \?/);
  assert.equal(KEEP_DAYS, 90);
  assert.equal(await recordMiss(fakeDb({ fail: 'D1_ERROR: no such table: search_misses' }), 'x', 'none', NOW), false);
  assert.equal(await recordMiss(db, '', 'none', NOW), false);
  assert.equal(await recordMiss(db, 'x', 'other', NOW), false);
});

test('what counts as a miss: no exact match; an exact match or a sentence read as filters is not', () => {
  assert.equal(toolsResults('').missKind, null);
  assert.equal(toolsResults('?q=ollama').missKind, null);
  assert.equal(toolsResults('?q=zzqqxx').missKind, 'none');
});

test('/tools/ records a miss after the page is sent, only for people, and never breaks the page', async () => {
  const db = fakeDb(), later = [];
  const res = toolsPageResponse({ request: req('zzqqxx'), env: { DB: db }, waitUntil: p => later.push(p) });
  assert.equal(res.status, 200);
  await Promise.all(later);
  assert.deepEqual(db.calls[0][1].slice(0, 1), ['zzqqxx']);
  const db2 = fakeDb(); const later2 = [];
  toolsPageResponse({ request: req('zzqqxx', 'Googlebot/2.1'), env: { DB: db2 }, waitUntil: p => later2.push(p) });
  toolsPageResponse({ request: req('ollama'), env: { DB: db2 }, waitUntil: p => later2.push(p) });
  toolsPageResponse({ request: req('mail me@x.com'), env: { DB: db2 }, waitUntil: p => later2.push(p) });
  assert.equal(later2.length, 0);
  assert.equal(toolsPageResponse({ request: req('zzqqxx'), env: {} }).status, 200, 'no database: the page still works');
});

test('the admin list, the migration, the schema and the privacy page agree', async () => {
  assert.deepEqual(await missList({ prepare: () => ({ bind() { return this; }, async all() { throw new Error('no such table: search_misses'); } }) }), { terms: [], missing: true });
  const m = MIGRATIONS.find(x => x.name.startsWith('search_misses'));
  assert.match(m.sql, /^CREATE TABLE search_misses \(term TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL CHECK \(kind IN \('none','close'\)\), count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY \(term, day\)\)$/);
  assert.match(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'), /CREATE TABLE IF NOT EXISTS search_misses/);
  assert.match(readFileSync(new URL('../lib/privacy.js', import.meta.url), 'utf8'), /Searches with no match\./);
  assert.match(readFileSync(new URL('../public/assets/admin.js', import.meta.url), 'utf8'), /searches: searchesView/);
});
