#!/usr/bin/env node
// List the tools whose Free facts are due for their re-check (lib/recheck.js).
//
//   node scripts/recheck-due.mjs                 (npm run recheck:due) prints the list
//   node scripts/recheck-due.mjs --report file   also writes the issue body, and sets `due` and `summary` for GitHub Actions
//
// Reads only public/assets/tools.js. Never changes anything.

import { writeFileSync, appendFileSync } from 'node:fs';
import { TOOLS } from '../public/assets/tools.js';
import { dueList, dueReport, dueSummary } from '../lib/recheck.js';

const list = dueList(TOOLS);
const date = new Date().toISOString().slice(0, 10);
console.log(list.length ? `${dueSummary(list)}:` : 'No tool is due for a re-check in the next 14 days.');
for (const r of list) console.log(`  ${r.daysLeft < 0 ? 'OVERDUE' : `${r.daysLeft}d`.padStart(7)}  ${r.name} (last checked ${r.lastChecked || 'never'})`);

const at = process.argv.indexOf('--report');
if (at > -1 && process.argv[at + 1]) writeFileSync(process.argv[at + 1], dueReport(list, { date }));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `due=${list.length}\nsummary=${dueSummary(list)}\n`);
