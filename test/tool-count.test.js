import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FACT_COUNT, ROW_COUNT, TOOL_COUNT } from './helpers/tool-count.js';

test('tools.js and free-facts.json list the same number of tools (the count the other tests use)', () => {
  assert.equal(ROW_COUNT, FACT_COUNT, 'a tool was added to or removed from only one of public/assets/tools.js and data/free-facts.json');
  assert.ok(TOOL_COUNT >= 300, `the directory shrank to ${TOOL_COUNT}: tools are removed one by one on purpose, never in bulk`);
});
