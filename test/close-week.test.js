// scripts/close-week.mjs: a closed week's launches become directory entries built only from their launch entries
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { entryFor, guessTopics, missing, COUNT_PINS } from '../scripts/close-week.mjs';
import { TOPICS } from '../public/assets/tools.js';

const launch = {
  slug: 'demo-tool', name: 'Demo Tool', tagline: 'Transcribe meetings on your own computer', category: 'biz',
  description: 'Demo Tool turns meeting recordings into notes offline.\n\nMore text.', repo_url: 'https://github.com/acme/demo-tool',
  website_url: 'https://demo.example', license: 'MIT', launch_week: 6, launch_date: '2026-12-21', freeTier: 'Free (MIT)', cardRequired: 'no',
  dataLocation: 'Runs on your computer', setup: 'Desktop app', catch: 'Needs a GPU', paidDeps: { level: 'none', what: 'None' }, lastChecked: '2026-12-15',
};

test('an entry copies the launch facts and links, and never invents one', () => {
  const e = entryFor(launch);
  assert.equal(e.repo, 'acme/demo-tool'); assert.equal(e.badge, 'os'); assert.equal(e.localAI, 1);
  assert.equal(e.description, 'Demo Tool turns meeting recordings into notes offline.');
  for (const k of ['freeTier', 'cardRequired', 'dataLocation', 'setup', 'catch', 'lastChecked']) assert.equal(e.facts[k], launch[k], k);
  assert.deepEqual(e.facts.sources, ['https://github.com/acme/demo-tool#readme', 'https://www.openorbia.com/launch/demo-tool/']);
  assert.equal(e.facts.accessType, 'free');
  const closed = entryFor({ ...launch, repo_url: null, website_url: 'https://www.demo.example/app' });
  assert.equal(closed.repo, 'web:demo.example'); assert.equal(closed.badge, 'fsh');
});

test('topics are known topics, at most three, with local-ai kept when it fits', () => {
  const known = new Set(Object.values(TOPICS).flat());
  const t = guessTopics(launch);
  assert.ok(t.length >= 1 && t.length <= 3); assert.ok(t.every(x => known.has(x)), t.join());
  assert.ok(t.includes('transcription') && t.includes('local-ai'));
  assert.deepEqual(guessTopics({ ...launch, tagline: 'x', description: 'y' }), ['automation'], 'falls back by category');
});

test('only closed weeks count, and the pinned tool counts it updates exist', () => {
  assert.deepEqual(missing([launch], new Set(), Date.parse('2026-12-23T00:00:00Z')).length, 0);
  assert.deepEqual(missing([launch], new Set(), Date.parse('2026-12-29T00:00:00Z')).length, 1);
  assert.deepEqual(missing([launch], new Set(['demo-tool']), Date.parse('2026-12-29T00:00:00Z')).length, 0);
  for (const f of COUNT_PINS) assert.match(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'), /assert\.equal\((?:ROWS|rows|data|TOOLS)\.length, \d+\);/, f);
});
