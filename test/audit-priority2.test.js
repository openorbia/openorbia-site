// Audit priority 2: instant "Find my free setup" matches and the developer quickstarts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suggest, words } from '../public/assets/free-setup.js';
import { TOOLS } from '../public/assets/tools.js';
import { renderRequest } from '../lib/form-pages.js';
import { renderDevelopers } from '../lib/developers.js';

test('suggest matches words from the checked facts, honours constraints, and returns nothing for empty or unrelated text', () => {
  assert.deepEqual(words('I want to transcribe my meetings'), ['transcribe', 'meetings']);
  assert.deepEqual(suggest('', {}), []);
  assert.deepEqual(suggest('zzzqqq', {}), []);
  const found = suggest('record and summarize meetings', {});
  assert.ok(found.length > 0 && found.length <= 3);
  assert.ok(found.some(t => t.slug === 'meetily'));
  for (const t of suggest('resume', { noCard: true })) assert.equal(t.facts.cardRequired, 'no');
  for (const t of suggest('resume', { audience: 'job' })) assert.equal(t.category, 'job');
  assert.ok(suggest('ai', { runsLocally: true }, TOOLS).every(t => t.localAI || /computer|laptop|locally|on-device/i.test(t.facts.dataLocation || '')));
});

test('the request page has the suggestions box and loads its module; the script imports every name it uses', () => {
  const html = renderRequest({ siteKey: 'x' });
  assert.ok(html.includes('id="suggest"') && /<script type="module" src="[^"]*request-suggest\.js/.test(html));
  assert.ok(html.includes('Nothing you type here is sent until you press Send my question.'));
  const js = readFileSync(new URL('../public/assets/request-suggest.js', import.meta.url), 'utf8');
  assert.match(js, /import \{ suggest \} from '\.\/free-setup\.js/);
  assert.match(js, /import \{ accessLabel \} from '\.\/facts\.js/);
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(js), 'nothing typed leaves the browser');
});

test('the developers page has curl, JavaScript and Python quickstarts and an MCP config and JSON-RPC example', () => {
  const html = renderDevelopers();
  for (const s of ['id="qs-h"', 'aria-label="JavaScript"', 'aria-label="Python"', '&quot;mcpServers&quot;', '&quot;method&quot;:&quot;tools/call&quot;', 'search_free_tools']) assert.ok(html.includes(s), s);
});
