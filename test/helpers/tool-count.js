// How many tools /tools/ lists, in one place. It used to be typed into six tests, so every pull request that added a tool
// collided with every other one. The two sources are written separately (public/assets/tools.js ROWS by hand, data/free-facts.json
// with its sources), so each is checked against the other: a tool added to only one of them, or lost from one, still fails.
import { readFileSync } from 'node:fs';
import { ROWS } from '../../public/assets/tools.js';

const facts = JSON.parse(readFileSync(new URL('../../data/free-facts.json', import.meta.url), 'utf8'));
export const FACT_COUNT = facts.length;
export const ROW_COUNT = ROWS.length;
// The expected count: the facts file. test/tool-count.test.js checks that tools.js agrees with it.
export const TOOL_COUNT = FACT_COUNT;
