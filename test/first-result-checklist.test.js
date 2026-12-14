// The "First useful result" steps as a checklist (lib/first-result.js, public/assets/first-result.js): a checkbox per step, a Copy
// button per command, a count of the ticked steps, remembered in this browser only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { renderFirstResult, stepCommands } from '../lib/first-result.js';
import { renderTool } from '../lib/tool-pages.js';
import { toolBySlug, TOOLS } from '../public/assets/tools.js';
import { asset } from '../lib/asset-versions.js';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const script = file('public/assets/first-result.js');

test('each step is a real labelled checkbox, and each command gets its own Copy button with the exact text', () => {
  const g = toolBySlug('garak');
  const html = renderTool(g);
  const steps = g.facts.firstResult.steps;
  assert.ok(html.includes('<ol class="fr-steps" data-fr-steps="garak">'));
  steps.forEach((s, i) => assert.ok(html.includes(`<label class="fr-tick"><input type="checkbox" data-fr-step="${i}"><span>`), `step ${i}`));
  const cmds = steps.flatMap(stepCommands);
  assert.deepEqual(cmds, ['python -m pip install -U garak', 'python3 -m garak --target_type huggingface --target_name gpt2 --spec probes.dan.Dan_11_0']);
  for (const c of cmds) assert.ok(html.includes(`<button class="copy fr-copy" type="button" data-copy="${c}" data-copied="Copied" aria-label="Copy command: ${c}">Copy</button>`), c);
  assert.ok(html.includes('and copy the commands exactly as shown'));
  assert.ok(html.includes(`<script src="${asset('first-result.js')}" defer></script>`));
});

test('a tool whose steps have no commands gets no Copy buttons; without a slug there is no checklist script', () => {
  const jan = renderTool(toolBySlug('jan'));
  assert.ok(!jan.includes('fr-copy') && !jan.includes('copy the commands'));
  assert.ok(jan.includes('data-fr-steps="jan"'));
  const bare = renderFirstResult(toolBySlug('jan').facts.firstResult);
  assert.ok(!bare.includes('data-fr-steps') && !bare.includes('first-result.js'));
  assert.equal(renderFirstResult(toolBySlug('jan').facts.firstResult, 'bad slug"><x'), bare, 'a strange slug is ignored');
  for (const t of TOOLS.filter(t => !t.facts.firstResult)) assert.ok(!renderTool(t).includes('first-result.js'), t.slug);
});

// ---- the script, against a small fake DOM ----
function runChecklist({ steps = 3, stored = null, storage = 'ok' } = {}) {
  const items = Array.from({ length: steps }, (_, i) => {
    const li = { classList: { set: new Set(), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); } } };
    const box = { checked: false, dataset: { frStep: String(i) }, closest: () => li };
    return { li, box };
  });
  let onChange = null;
  const list = { dataset: { frSteps: 'garak' }, querySelectorAll: () => items.map(x => x.box), addEventListener: (t, fn) => { onChange = fn; } };
  const progress = { hidden: true, textContent: '' };
  const store = new Map(stored ? [['openorbia:first-result:garak', stored]] : []);
  const localStorage = storage === 'throws'
    ? { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }
    : { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const document = { querySelector: s => (s === '[data-fr-steps]' ? list : s === '[data-fr-progress]' ? progress : null) };
  vm.runInNewContext(script, { document, localStorage, JSON, Number, Set, Array });
  return { items, progress, store, change: () => onChange() };
}

test('the count, the remembered ticks, and a browser that blocks storage', () => {
  const fresh = runChecklist();
  assert.equal(fresh.progress.hidden, false);
  assert.equal(fresh.progress.textContent, '0 of 3 steps done');
  fresh.items[0].box.checked = true; fresh.items[2].box.checked = true; fresh.change();
  assert.equal(fresh.progress.textContent, '2 of 3 steps done');
  assert.equal(fresh.store.get('openorbia:first-result:garak'), '[0,2]');
  assert.ok(fresh.items[0].li.classList.set.has('fr-done') && !fresh.items[1].li.classList.set.has('fr-done'));

  const back = runChecklist({ stored: '[0,1,2]' });
  assert.deepEqual(back.items.map(x => x.box.checked), [true, true, true]);
  assert.equal(back.progress.textContent, 'All 3 steps done. Check that you see the expected result below.');

  const junk = runChecklist({ stored: '{"x":1}' });
  assert.equal(junk.progress.textContent, '0 of 3 steps done', 'bad stored data is ignored');

  const blocked = runChecklist({ storage: 'throws' });
  blocked.items[1].box.checked = true; blocked.change();
  assert.equal(blocked.progress.textContent, '1 of 3 steps done', 'still counts when storage is blocked');
});

test('nothing leaves the browser', () => {
  for (const banned of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'innerHTML', 'document.cookie']) assert.ok(!script.includes(banned), banned);
});

test('step numbers are drawn in their own column, not by the list marker that iPhone Safari drew over the tick box', () => {
  const css = readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8');
  assert.ok(!/\.fr-steps li::marker/.test(css), 'no ::marker on the steps');
  assert.match(css, /\.fr-steps\{list-style:none;padding-left:0;counter-reset:fr-step\}/);
  assert.match(css, /\.fr-steps li\{counter-increment:fr-step\}/);
  assert.match(css, /\.fr-steps \.fr-tick::before\{content:counter\(fr-step\) "\.";flex:none;width:18px;/);
});
