import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hfModelId, latestDate, monthsSince } from '../ops/scripts/activity.mjs';

test('only a Hugging Face model page counts as a model source', () => {
  assert.equal(hfModelId('https://huggingface.co/hexgrad/Kokoro-82M'), 'hexgrad/Kokoro-82M');
  assert.equal(hfModelId('https://huggingface.co/deepseek-ai/DeepSeek-V3.2'), 'deepseek-ai/DeepSeek-V3.2');
  assert.equal(hfModelId('https://huggingface.co/datasets/org/x'), null);
  assert.equal(hfModelId('https://huggingface.co/spaces/org/x'), null);
  assert.equal(hfModelId('https://huggingface.co/org/x/blob/main/README.md'), null);
  assert.equal(hfModelId('http://huggingface.co/org/x'), null);
  assert.equal(hfModelId('https://github.com/org/x'), null);
  assert.equal(hfModelId('not a url'), null);
});

test('the latest activity is the newest of the GitHub push and the model update', () => {
  assert.equal(latestDate(['2025-08-01', '2026-11-30T10:00:00.000Z', null]), '2026-11-30');
  assert.equal(latestDate([null, undefined]), null);
  assert.equal(monthsSince('2026-01-01', Date.parse('2026-07-01')), 6);
  assert.equal(monthsSince(null), null);
});

test('the weekly check uses that activity date for the 6-month rule', () => {
  const src = readFileSync(new URL('../ops/scripts/tool-facts.mjs', import.meta.url), 'utf8');
  assert.match(src, /monthsSince\(lastActivity\)/);
  assert.match(src, /huggingface\.co\/api\/models\//);
});
