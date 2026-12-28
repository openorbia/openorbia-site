// One set of definitions for the list's numbers (lib/metrics.js), and one paid policy, used the same way on every page
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listMetrics, runsFreeSentence, METRIC_LABELS, DATA_VERSION } from '../lib/metrics.js';
import { TOOLS } from '../public/assets/tools.js';
import { aboutResponse } from '../lib/about.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the counts add up and match the latest Free AI Index version', () => {
  const m = listMetrics(), c = HISTORY.entries.at(-1).counts;
  assert.equal(DATA_VERSION, HISTORY.entries.at(-1).date);
  assert.equal(m.runsFree, m.noPaidAtAll + m.paidOptional);
  assert.equal(m.runsFree + m.paidRequired, m.listed);
  assert.equal(m.noCard + m.cardRequired + m.cardUnconfirmed, m.listed);
  if (HISTORY.toolsHash && c.tools === TOOLS.length) {
    assert.equal(m.noCard, c.card.no); assert.equal(m.paidRequired, c.paidService.required);
    assert.equal(m.localAI, c.localAI); assert.equal(m.openSource, c.openSource);
  }
});

test('no public text says the run-free tools need "no paid service at all"', () => {
  for (const p of ['public/index.html', 'public/llms.txt', 'public/llms-full.txt', 'lib/about.js', 'lib/llms.js', 'scripts/build-home.mjs']) {
    assert.ok(!/run free[^.\n]{0,20}no paid service at all/.test(read(p)), p);
  }
  assert.ok(read('public/index.html').includes(`<span>${METRIC_LABELS.runsFree}</span>`));
  assert.ok(read('public/llms.txt').includes(runsFreeSentence()));
});

test('About states what is paid and what is never for sale, and dates its numbers', async () => {
  const html = await aboutResponse().text();
  assert.ok(html.includes('id="paid-h">What\'s paid, and what isn\'t<'));
  for (const s of ['Launchpad Boost', 'Directory submissions', 'Never for sale', 'AI Freedom Index grade']) assert.ok(html.includes(s), s);
  assert.ok(html.includes(`Numbers from the list of ${DATA_VERSION}`));
  assert.ok(!/only paid product/.test(html));
  assert.ok(!read('lib/makers.js').includes('no premium spots'));
});
