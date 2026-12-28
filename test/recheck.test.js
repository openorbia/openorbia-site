// The weekly recheck reminder (lib/recheck.js, scripts/recheck-due.mjs, .github/workflows/recheck-due.yml) and the live count on
// /how-we-check/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueList, dueReport, dueSummary, WARN_DAYS } from '../lib/recheck.js';
import { recheckNow } from '../lib/how-we-check.js';

const NOW = Date.parse('2027-02-10T12:00:00Z');
const t = (slug, lastChecked) => ({ slug, name: slug.toUpperCase(), facts: { lastChecked } });
const tools = [t('fresh', '2027-02-01'), t('soon', '2026-11-15'), t('late', '2026-10-01'), t('nodate', '')];

test('overdue and soon-due tools are listed, most urgent first; fresh ones are not', () => {
  const list = dueList(tools, NOW);
  assert.deepEqual(list.map(r => r.slug), ['nodate', 'late', 'soon']);
  assert.ok(list.find(r => r.slug === 'late').daysLeft < 0);
  const soon = list.find(r => r.slug === 'soon');
  assert.ok(soon.daysLeft >= 0 && soon.daysLeft <= WARN_DAYS);
  assert.equal(soon.due, '2027-02-15');
  assert.equal(dueSummary(list), '2 overdue, 1 due within 14 days');
  const md = dueReport(list, { date: '2027-02-10' });
  assert.ok(md.includes('## Overdue (2)') && md.includes('[SOON](https://www.openorbia.com/tool/soon/) | 2026-11-15 | 2027-02-15 |'));
});

test('/how-we-check/ says how many tools are inside the window, counted when the page is drawn', () => {
  assert.equal(recheckNow([t('a', '2027-02-01')], NOW), 'Right now all 1 tools were checked in the last 3 months. A weekly reminder lists any tool that comes due, so none is missed.');
  assert.equal(recheckNow(tools, NOW), 'Right now 2 of 4 tools are inside that window, and 2 are being re-checked.');
});

test('the workflow is read-only apart from its one issue, pinned, and runs the script', () => {
  const yml = readFileSync(new URL('../.github/workflows/recheck-due.yml', import.meta.url), 'utf8');
  assert.ok(yml.includes('permissions:\n  contents: read\n  issues: write'));
  assert.ok(yml.includes('node scripts/recheck-due.mjs --report'));
  assert.ok(yml.includes('persist-credentials: false'));
  for (const m of yml.matchAll(/uses: (\S+)/g)) assert.match(m[1], /@[0-9a-f]{40}$/, `${m[1]} is pinned to a commit`);
});
