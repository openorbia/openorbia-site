// What the maker sells (accessType): every listed tool has one, read from its official pricing page, README or docs, and it is the
// same in public/assets/tools.js and data/free-facts.json. Shown as a "Plans" tag on /tools/ cards, a row in the tool pages'
// Quick facts and a row in the compare tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROWS, TOOLS } from '../public/assets/tools.js';
import { ACCESS_TYPES, ACCESS_TYPE_LABELS, accessType, accessTypeLabel, accessTypeTag } from '../public/assets/facts.js';
import { compareRows } from '../public/assets/compare-rows.js';
import { renderToolsPage } from '../lib/tools-page.js';
import { beforeYouLaunch } from '../lib/tool-pages.js';
import { TOOL_COUNT } from './helpers/tool-count.js';

const factsFile = JSON.parse(readFileSync(new URL('../data/free-facts.json', import.meta.url), 'utf8'));
const byRepo = new Map(factsFile.map(x => [x.repo.toLowerCase(), x]));

test('every row has an allowed accessType that matches the data file', () => {
  assert.equal(ROWS.length, TOOL_COUNT);   // the count lives in test/helpers/tool-count.js (the history of additions is in git log)
  for (const r of ROWS) {
    const f = r[8], x = byRepo.get(r[1].toLowerCase());
    assert.ok(ACCESS_TYPES.includes(f.accessType), `${r[0]}: accessType "${f.accessType}"`);
    assert.ok(x, `${r[0]}: in the data file`);
    assert.equal(f.accessType, x.accessType, `${r[0]}: accessType matches data/free-facts.json`);
  }
  assert.ok(factsFile.every(x => ACCESS_TYPES.includes(x.accessType)), 'every data entry has an allowed accessType');
});

test('every accessType is backed by at most 3 official https sources', () => {
  for (const x of factsFile) assert.ok(x.sources.length >= 1 && x.sources.length <= 3 && x.sources.every(u => u.startsWith('https://')), x.name);
});

test('labels: one per value, and nothing is made up for a missing or unknown value', () => {
  assert.deepEqual(Object.keys(ACCESS_TYPE_LABELS).sort(), [...ACCESS_TYPES].sort());
  assert.equal(accessTypeLabel({ accessType: 'free' }), 'Free');
  assert.equal(accessTypeLabel({ accessType: 'freemium' }), 'Free plan + paid tiers');
  assert.equal(accessTypeLabel({ accessType: 'open-core' }), 'Open source + paid plans');
  assert.equal(accessTypeLabel({ accessType: 'not-confirmed' }), 'Not confirmed');
  for (const f of [undefined, null, {}, { accessType: 'paid' }, { accessType: 'FREE' }]) {
    assert.equal(accessType(f), '');
    assert.equal(accessTypeLabel(f), '');
    assert.equal(accessTypeTag(f), '');
  }
});

test('/tools/ cards: each card carries its Plans tag', () => {
  const html = renderToolsPage();
  const tags = html.match(/<span class="tg at at-[a-z-]+"[^>]*>Plans: [^<]+<\/span>/g) || [];
  assert.equal(tags.length, ROWS.length);
  for (const v of ACCESS_TYPES) {
    const n = ROWS.filter(r => r[8].accessType === v).length;
    assert.equal(tags.filter(t => t.includes(`at-${v}"`)).length, n, v);
  }
});

test('tool pages (Quick facts) and compare rows show the same label', () => {
  for (const t of TOOLS) {
    const label = ACCESS_TYPE_LABELS[t.facts.accessType];
    assert.ok(beforeYouLaunch(t).includes(`<dt>Plans</dt><dd>${label}</dd>`), `${t.slug}: Quick facts`);
    assert.deepEqual(compareRows(t).find(([k]) => k === 'Plans'), ['Plans', label], `${t.slug}: compare row`);
  }
});
