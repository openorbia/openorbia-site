// The AI Finder (/finder/), My Workspace (/workspace/) and the AI Hub (/hub/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, TOPICS } from '../public/assets/tools.js';
import { GOALS, stepsFor, matchGoal, buildWorkflow, readOptions, optionsQuery, FINDER_DEFAULTS, signUp, MAX_GOAL } from '../public/assets/finder-pick.js';
import { fits, COMPUTERS } from '../public/assets/stack-pick.js';
import { workflowHtml, noMatchHtml } from '../public/assets/finder-view.js';
import { clean, load, store, toggleSaved, addRecent, addList, toggleInList, addFlow, removeFlow, KEY, MAX } from '../public/assets/workspace-store.js';
import { compareRows } from '../public/assets/compare-rows.js';
import { renderFinder, finderResponse, FINDER_PATHS } from '../lib/finder.js';
import { renderHub, HUB_SECTIONS, hubTools } from '../lib/hub.js';
import { renderWorkspace } from '../lib/workspace.js';
import { renderTool } from '../lib/tool-pages.js';
import { stackRank } from '../lib/stack.js';
import { STATIC_PATHS, sitemapResponse } from '../lib/seo.js';

const memory = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const known = new Set(Object.values(TOPICS).flat());

test('every goal step names real topics, and each ready-made goal is found again from its own label', () => {
  for (const [k, g] of Object.entries(GOALS)) {
    for (const [label, topics, need] of g.steps) {
      assert.ok(label && topics.length, k);
      for (const t of topics) assert.ok(known.has(t), `${k}: ${t}`);
      assert.ok(!need || need instanceof RegExp);
    }
    assert.equal(stepsFor(g.label).key, k, g.label);
  }
});

test('plain words find a goal, single job words build their own steps, and nonsense finds nothing', () => {
  assert.equal(matchGoal('I want to create YouTube videos for free'), 'youtube');
  assert.equal(stepsFor('help me with my homework').key, 'research');
  const own = stepsFor('translate my voice notes');
  assert.equal(own.key, null);
  assert.deepEqual(own.steps.map(s => s[0]), ['Translate it', 'Make a voice']);
  assert.deepEqual(stepsFor('xyzzy').steps, []);
  assert.ok(stepsFor('x'.repeat(5000) + ' youtube').steps.length >= 0);   // long input is cut, never throws
});

test('every pick fits the answers, matches the step, never needs a paid service, and a power user gets every step', () => {
  const rank = stackRank();
  for (const c of Object.keys(COMPUTERS)) for (const k of ['never', 'ok']) for (const p of ['any', 'mine']) {
    for (const key of Object.keys(GOALS)) {
      const plan = stepsFor(key), o = { c, k, p }, steps = buildWorkflow(TOOLS, TOPICS, plan, o, rank);
      steps.forEach((s, i) => {
        const [, topics, need] = plan.steps[i];
        for (const t of [s.pick, ...s.more].filter(Boolean)) {
          assert.ok(fits(t, { ...o, p: plan.privacy || p }), `${key}/${s.label}: ${t.slug}`);
          assert.ok(topics.some(x => (TOPICS[t.slug] || []).includes(x)));
          assert.ok(!need || need.test(t.description), `${key}/${s.label}: ${t.slug} "${t.description}"`);
          assert.notEqual(t.facts.paidDeps?.level, 'required');
          if (k === 'never') assert.equal(t.facts.cardRequired, 'no');
        }
      });
    }
  }
  for (const key of Object.keys(GOALS)) assert.ok(buildWorkflow(TOOLS, TOPICS, stepsFor(key), { c: 'power', k: 'never', p: 'any' }, rank).every(s => s.pick), key);
  const yt = buildWorkflow(TOOLS, TOPICS, stepsFor('youtube'), FINDER_DEFAULTS, rank);
  assert.ok(/text-to-speech|reads text aloud|voice generation|audiobook/i.test(yt[1].pick.description), 'the voiceover step picks a voice tool');
});

test('the address is read only from the allowed lists, and the goal is cut to its limit', () => {
  const o = readOptions('?q=' + 'a'.repeat(400) + '&c=<x>&k=ok&p=mine');
  assert.equal(o.q.length, MAX_GOAL);
  assert.deepEqual({ c: o.c, k: o.k, p: o.p }, { c: FINDER_DEFAULTS.c, k: 'ok', p: 'mine' });
  const a = { q: 'make music', c: 'browser', k: 'never', p: 'any' };
  assert.deepEqual(readOptions(optionsQuery(a)), a);
});

test('"No sign-up needed" shows only where the docs were checked for it', () => {
  for (const t of TOOLS) {
    const s = signUp(t);
    if (t.facts.account === 'no') assert.equal(s, 'No sign-up needed');
    else if (t.facts.account === 'yes') assert.equal(s, 'Needs an account');
    else assert.equal(s, null);
  }
});

test('the workflow view escapes everything typed', () => {
  const html = noMatchHtml('<img src=x onerror=alert(1)>');
  assert.ok(!html.includes('<img'));
  const steps = buildWorkflow(TOOLS, TOPICS, stepsFor('youtube'), FINDER_DEFAULTS, stackRank());
  const w = workflowHtml('<b>"x"</b>', steps);
  assert.ok(!w.includes('<b>"x"</b>') && w.includes('&lt;b&gt;'));
  assert.equal((w.match(/data-save="/g) || []).length, steps.filter(s => s.pick).length);
});

test('the pages: no inline script, module scripts, goal pages, a 404 for an unknown goal, and in the sitemap', async () => {
  for (const html of [renderFinder(), renderFinder('youtube'), renderHub(), renderWorkspace()]) {
    assert.ok(!/<script(?![^>]*(\bsrc=|application\/ld\+json))[^>]*>/.test(html), 'no inline script');
  }
  const yt = renderFinder('youtube');
  assert.ok(yt.includes('Your free workflow') && yt.includes('"@type":"HowTo"'));
  assert.ok(renderWorkspace().includes('noindex'));
  assert.equal(finderResponse('nope').status, 404);
  assert.equal(finderResponse('podcast').status, 200);
  assert.ok(STATIC_PATHS.includes('/hub/'));
  const xml = await (await sitemapResponse({ request: new Request('https://www.openorbia.com/sitemap.xml'), env: {} })).text();
  for (const p of [...FINDER_PATHS, '/hub/']) assert.ok(xml.includes(`https://www.openorbia.com${p}<`), p);
  assert.ok(!xml.includes('/workspace/'));
});

test('the hub lists only fitting tools for each section, and every section has tools', () => {
  for (const sec of HUB_SECTIONS) {
    const tools = hubTools(sec);
    assert.ok(tools.length >= 4, sec[0]);
    for (const t of tools) {
      assert.notEqual(t.facts.paidDeps?.level, 'required');
      assert.ok(['yes', 'no'].includes(t.facts.cardRequired));
      assert.ok(sec[3].some(k => (TOPICS[t.slug] || []).includes(k)));
    }
  }
});

test('tool pages carry the Save button and the workspace script', () => {
  const html = renderTool(TOOLS[0]);
  assert.ok(html.includes(`data-save="${TOOLS[0].slug}"`) && html.includes(`data-recent="${TOOLS[0].slug}"`) && html.includes('workspace-button.js'));
});

test('compare tables show "Account needed" only from checked facts', () => {
  for (const t of TOOLS) {
    const row = compareRows(t).find(r => r[0] === 'Account needed');
    assert.equal(row[1], t.facts.account === 'no' ? 'No account needed' : t.facts.account === 'yes' ? 'Yes, an account' : 'Not confirmed');
  }
});

test('the workspace store keeps only clean values, on this device', () => {
  const s = memory();
  toggleSaved('ollama', s); toggleSaved('jan', s); toggleSaved('ollama', s);
  assert.deepEqual(load(s).saved, ['jan']);
  for (let i = 0; i < 20; i++) addRecent(`tool-${i}`, s);
  assert.equal(load(s).recent.length, MAX.recent);
  assert.equal(load(s).recent[0], 'tool-19');
  addList('My writing tools', s); toggleInList('My writing tools', 'jan', s);
  assert.deepEqual(load(s).lists, { 'My writing tools': ['jan'] });
  addFlow({ title: 'Make music', q: 'make music', c: 'laptop', k: 'never', p: 'any', steps: [['Make the music', 'ace-step'], ['Bad', '../x']], at: '2026-12-28' }, s);
  assert.deepEqual(load(s).flows[0].steps, [['Make the music', 'ace-step'], ['Bad', null]]);
  removeFlow(0, s); assert.equal(load(s).flows.length, 0);
  // anything broken or hostile is cleaned, never trusted
  s.setItem(KEY, '{not json'); assert.deepEqual(load(s).saved, []);
  const c = clean({ saved: ['<script>', 'ok-slug', 'ok-slug', 5], lists: { ['x'.repeat(99)]: ['a', '"b"'], __proto__: ['z'] }, flows: [{ title: '', q: 'x' }, { title: 'T', c: 'javascript:', steps: 'no' }] });
  assert.deepEqual(c.saved, ['ok-slug']);
  assert.deepEqual(Object.values(c.lists), [['a']]);
  assert.equal(Object.keys(c.lists)[0].length, MAX.name);
  assert.deepEqual(c.flows.map(f => [f.title, f.c, f.steps]), [['T', 'laptop', []]]);
  assert.equal(store(c, { setItem() { throw new Error('full'); } }), false);
});
