// The weekly digest draft (lib/weekly-digest.js, ops/scripts/weekly-digest.mjs): built from the Free AI Index history, never delivered by the script
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { digestData, renderDigest } from '../lib/weekly-digest.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const ENTRIES = [
  { date: '2026-11-01', added: [{ slug: 'old', name: 'Old' }], changed: [] },
  { date: '2026-12-01', added: [{ slug: 'new-one', name: 'New One' }], changed: [{ slug: 'n8n', name: 'n8n', fields: [{ field: 'license', from: 'MIT', to: 'AGPL-3.0' }] }] },
  { date: '2026-12-03', added: [], changed: [] },
];
const NOW = Date.parse('2026-12-04T12:00:00Z');

test('only the last 7 days are used, with what was added and what changed', () => {
  const d = digestData(ENTRIES, { now: NOW });
  assert.deepEqual(d.added.map(t => t.slug), ['new-one']);
  assert.equal(d.changed.length, 1);
  assert.deepEqual([d.from, d.to], ['2026-12-01', '2026-12-03']);
  assert.equal(digestData(ENTRIES, { now: NOW, days: 60 }).added.length, 2);
});

test('the draft says it is a draft, links each tool, shows old and new wording, reminds about the unsubscribe link and lists no launches', () => {
  const md = renderDigest(digestData(ENTRIES, { now: NOW }), { today: '2026-12-04' });
  assert.match(md, /\*\*DRAFT\.\*\*/);
  assert.ok(md.includes('Nothing was sent') && md.includes('add the unsubscribe link before sending'));
  assert.ok(md.includes('[New One](https://www.openorbia.com/tool/new-one/)'));
  assert.ok(md.includes('is now "AGPL-3.0" (was "MIT")'));
  assert.ok(md.includes('they come from the live database'));
});

test('a quiet week gives no digest to send', () => {
  const md = renderDigest(digestData(ENTRIES, { now: Date.parse('2027-03-01T00:00:00Z') }), { today: '2027-03-01' });
  assert.ok(md.includes('there is no digest to send') && !md.includes('## '));
});

test('the script only reads the index, makes no network request, and the ops README names it', () => {
  const cli = file('ops/scripts/weekly-digest.mjs'), lib = file('lib/weekly-digest.js');
  assert.ok(cli.includes('free-ai-index.json'));
  assert.equal((cli.match(/writeFileSync\(/g) || []).length, 1);
  assert.ok(!/fetch\(|XMLHttpRequest|https?\.request|nodemailer|smtp/i.test(cli + lib), 'it makes no network request at all');
  assert.ok(file('ops/README.md').includes('weekly-digest.mjs'));
});
