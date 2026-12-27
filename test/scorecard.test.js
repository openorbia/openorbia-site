import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseResult, scorecardFor, viewerUrl } from '../lib/scorecard.js';
import { apiTool } from '../lib/tools-api.js';
import { renderTool } from '../lib/tool-pages.js';
import { TOOLS, FOR_OPTIONS, ALSO_FOR, LIVE_AUDIENCES } from '../public/assets/tools.js';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const tool = { slug: 'x', repo: 'acme/x' };
const data = scores => ({ checkedOn: '2026-12-28', scores });

test('a Scorecard API answer becomes { score, date }; anything odd is dropped', () => {
  assert.deepEqual(parseResult({ date: '2026-12-22T03:04:05Z', score: 6.43, checks: [] }), { score: 6.4, date: '2026-12-22' });
  assert.equal(parseResult({ date: '2026-12-22', score: 11 }), null);
  assert.equal(parseResult({ date: 'soon', score: 5 }), null);
  assert.equal(parseResult({ score: 'n/a', date: '2026-12-22' }), null);
  assert.equal(parseResult(null), null);
});

test('a tool shows its score only when the scan is recent', () => {
  const sc = scorecardFor(tool, NOW, data({ 'acme/x': { score: 6.4, date: '2026-12-22' } }));
  assert.deepEqual(sc, { score: 6.4, date: '2026-12-22', label: 'Dec 22, 2026', url: 'https://scorecard.dev/viewer/?uri=github.com/acme/x' });
  assert.equal(scorecardFor(tool, NOW, data({ 'acme/x': { score: 6.4, date: '2026-07-01' } })), null, 'older than 120 days');
  assert.equal(scorecardFor(tool, NOW, data({})), null, 'not scanned');
  assert.equal(scorecardFor({ slug: 'web' }, NOW, data({ 'acme/x': { score: 6, date: '2026-12-22' } })), null, 'closed source');
  assert.equal(viewerUrl('a/b'), 'https://scorecard.dev/viewer/?uri=github.com/a/b');
});

test('the tool page and the API word it as an outside signal, never an audit', () => {
  const src = readFileSync(new URL('../lib/tool-pages.js', import.meta.url), 'utf8');
  assert.match(src, /OpenSSF Scorecard \$\{esc\(sc\.score\.toFixed\(1\)\)\}\/10 · <a href="\$\{esc\(sc\.url\)\}" target="_blank" rel="noopener">independent maintenance score<\/a>, scanned \$\{esc\(sc\.label\)\}\. Not an audit\./);
  const api = readFileSync(new URL('../lib/tools-api.js', import.meta.url), 'utf8');
  assert.match(api, /note: 'Independent maintenance score, not a security audit'/);
  // with today's file (no scans yet), no page shows a score line and the API says null
  const t = TOOLS.find(x => x.repo);
  assert.ok(!renderTool(t).includes('OpenSSF Scorecard') || JSON.parse(readFileSync(new URL('../data/scorecard.json', import.meta.url), 'utf8')).scores[t.repo]);
  assert.ok('openssf_scorecard' in apiTool(t));
});

test('the API lists every audience a tool is in, the same keys as /tools/?for=', () => {
  for (const t of TOOLS) {
    const a = apiTool(t).audiences;
    assert.ok(a.includes(t.category), `${t.slug} keeps its main category`);
    for (const k of a) assert.ok(Object.hasOwn(FOR_OPTIONS, k));
    for (const k of Object.keys(LIVE_AUDIENCES)) assert.equal(a.includes(k), ALSO_FOR[k].includes(t.name), `${t.slug} ${k}`);
  }
  const keys = new Set(TOOLS.flatMap(t => apiTool(t).audiences));
  assert.ok(keys.size > 3, 'more than the three main categories show up');
});

test('the Monday data refresh reads Scorecard, from the documented API host only', () => {
  const wf = readFileSync(new URL('../.github/workflows/refresh-data.yml', import.meta.url), 'utf8');
  assert.match(wf, /npm run fetch:scorecard/);
  const script = readFileSync(new URL('../scripts/fetch-scorecard.mjs', import.meta.url), 'utf8');
  assert.deepEqual([...new Set(script.match(/https:\/\/[a-z.]+\//g))].sort(), ['https://api.scorecard.dev/', 'https://github.com/', 'https://www.openorbia.com/']);
});
