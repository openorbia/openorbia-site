// /stack/: Build my free AI stack
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, TOPICS, canFeature } from '../public/assets/tools.js';
import { ROLES, COMPUTERS, readAnswers, answersQuery, buildStack, fits, canFeatureTool } from '../public/assets/stack-pick.js';
import { renderStack, stackRank } from '../lib/stack.js';
import { STATIC_PATHS } from '../lib/seo.js';

const all = () => Object.keys(ROLES).flatMap(r => Object.keys(COMPUTERS).flatMap(c => ['never', 'ok'].flatMap(k => ['any', 'mine'].map(p => ({ r, c, k, p })))));

test('every job is a real topic, and the browser copy of canFeature matches the list\'s', () => {
  const known = new Set(Object.values(TOPICS).flat());
  for (const [r, role] of Object.entries(ROLES)) for (const [topic] of role.jobs) assert.ok(known.has(topic), `${r}: ${topic}`);
  for (const t of TOOLS) assert.equal(canFeatureTool(t), canFeature(t), t.slug);
});

test('a stack only holds tools that fit every answer, never a paid-service or Not confirmed tool, and no tool twice', () => {
  const rank = stackRank();
  for (const a of all()) {
    const stack = buildStack(TOOLS, TOPICS, a, rank), picks = stack.filter(s => s.pick).map(s => s.pick);
    assert.equal(new Set(picks.map(t => t.slug)).size, picks.length, JSON.stringify(a));
    for (const t of [...picks, ...stack.flatMap(s => s.more)]) {
      assert.ok(fits(t, a), `${t.slug} fits ${JSON.stringify(a)}`);
      assert.ok(t.facts.paidDeps?.level !== 'required' && ['yes', 'no'].includes(t.facts.cardRequired));
      if (a.k === 'never') assert.equal(t.facts.cardRequired, 'no');
      if (a.c === 'browser') assert.equal(t.facts.setup, 'Browser, ready to use');
    }
    for (const s of stack) if (s.pick) assert.ok(TOPICS[s.pick.slug].includes(s.topic));
  }
  const dev = buildStack(TOOLS, TOPICS, { r: 'dev', c: 'power', k: 'ok', p: 'any' }, rank);
  assert.ok(dev.every(s => s.pick), 'a power user who builds software gets a full stack');
});

test('answers come only from the allowed lists, and round-trip through the link', () => {
  assert.deepEqual(readAnswers('?r=<script>&c=power&k=ok&p=mine'), { r: 'biz', c: 'power', k: 'ok', p: 'mine' });
  const a = { r: 'job', c: 'browser', k: 'never', p: 'any' };
  assert.deepEqual(readAnswers(answersQuery(a)), a);
});

test('the page: four questions, the rank, the module script, no inline script, and in the sitemap', () => {
  const html = renderStack();
  assert.equal((html.match(/<fieldset/g) || []).length, 4);
  assert.match(html, /data-rank="[a-z0-9-]+(,[a-z0-9-]+)+"/);
  assert.match(html, /<script type="module" src="\/assets\/stack\.js\?v=[0-9a-f]+"><\/script>/);
  assert.ok(!/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>/.test(html), 'no inline script');
  assert.ok(STATIC_PATHS.includes('/stack/'));
});
