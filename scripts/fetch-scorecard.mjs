#!/usr/bin/env node
// Reads the OpenSSF Scorecard result of every listed open-source tool from the public REST API and saves data/scorecard.json, for the
// "OpenSSF Scorecard" line on tool pages (lib/scorecard.js). Read-only: one GET per repository, nothing sent about anyone.
//
//   node scripts/fetch-scorecard.mjs        (npm run fetch:scorecard)    run by the Monday data refresh; commit the file
//
// Source: "Scorecard REST API" in https://github.com/ossf/scorecard (README): GET https://api.scorecard.dev/projects/github.com/{owner}/{repo}
// Not every repository is scanned: those answer 404 and are left out. A repository that can't be read this time for another reason
// keeps its last saved result.

import { readFileSync, writeFileSync } from 'node:fs';
import { TOOLS } from '../public/assets/tools.js';
import { parseResult } from '../lib/scorecard.js';

const file = new URL('../data/scorecard.json', import.meta.url);
const saved = JSON.parse(readFileSync(file, 'utf8'));
const previous = saved.scores || {};
const headers = { accept: 'application/json', 'user-agent': 'openorbia-site fetch-scorecard (+https://www.openorbia.com/how-we-check/)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const scores = {}, kept = [];
let found = 0, none = 0;
for (const tool of TOOLS) {
  if (!tool.repo || !/^[\w.-]+\/[\w.-]+$/.test(tool.repo)) continue;
  try {
    const res = await fetch(`https://api.scorecard.dev/projects/github.com/${tool.repo}`, { headers, signal: AbortSignal.timeout(15000) });
    if (res.status === 404) { none++; continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const r = parseResult(await res.json());
    if (!r) throw new Error('no score in the answer');
    scores[tool.repo] = r; found++;
  } catch (e) {
    if (previous[tool.repo]) { scores[tool.repo] = previous[tool.repo]; kept.push(`${tool.repo} (${e.message})`); }
  }
  await sleep(150);
}
const sorted = Object.fromEntries(Object.entries(scores).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, `${JSON.stringify({ ...saved, checkedOn: new Date().toISOString().slice(0, 10), scores: sorted }, null, 2)}\n`);
console.log(`Scorecard: ${found} scanned repositories, ${none} not scanned by OpenSSF.`);
if (kept.length) console.log(`Kept the last result for ${kept.length}: ${kept.join(', ')}`);
