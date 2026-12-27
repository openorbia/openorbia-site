import { test } from 'node:test';
import assert from 'node:assert/strict';
import { factRows } from '../public/assets/facts.js';
import { toolBySlug, TOOLS } from '../public/assets/tools.js';
import { renderTool } from '../lib/tool-pages.js';
import { apiTool } from '../lib/tools-api.js';

test('"Account required" shows only when the docs say so: Yes or No, never a guess', () => {
  assert.deepEqual(factRows({ account: 'no' }), [{ key: 'account', label: 'Account required', value: 'No' }]);
  assert.deepEqual(factRows({ account: 'yes' })[0].value, 'Yes');
  assert.deepEqual(factRows({ account: 'maybe' }), []);
  assert.deepEqual(factRows({}), []);
});

test('the tools checked on 2026-12-27 carry it, from their own pages; the tool page and the API show it', () => {
  const want = { 'uvs-background-remover': 'no', riffwise: 'yes', aiva: 'yes', exa: 'yes', tavily: 'yes', 'pepys-transcribe': 'yes' };
  for (const [slug, v] of Object.entries(want)) {
    const t = toolBySlug(slug);
    assert.equal(t.facts.account, v, slug);
    assert.equal(apiTool(t).facts.account_required, v, slug);
    assert.ok(renderTool(t).includes(`<div><dt>Account required</dt><dd>${v === 'yes' ? 'Yes' : 'No'}</dd></div>`), slug);
  }
  const other = TOOLS.find(t => !t.facts.account);
  assert.equal(apiTool(other).facts.account_required, 'not_confirmed');
  assert.ok(!renderTool(other).includes('Account required'), 'no row when not confirmed');
});
