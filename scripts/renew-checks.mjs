#!/usr/bin/env node
// Moves the "Docs checked" date (lastChecked) to today for every tool whose official pages all still show exactly the text a person
// checked its facts against (renewable() in lib/source-check.js), in public/assets/tools.js and data/free-facts.json. It reads only
// the source check's saved snapshots (hashes and dates, never page text) and fetches nothing. Only the facts' own date moves: a first
// result keeps its own. Prints a Markdown list. Run by .github/workflows/renew-checks.yml after the weekly source check.
//
//   node scripts/renew-checks.mjs [.ops-cache/source-snapshots.json]

import { readFileSync, writeFileSync } from 'node:fs';
import { renewable } from '../lib/source-check.js';

let store = null;
try { store = JSON.parse(readFileSync(process.argv[2] || new URL('../.ops-cache/source-snapshots.json', import.meta.url), 'utf8')); } catch { /* no snapshots yet */ }
const list = renewable(JSON.parse(readFileSync(new URL('../data/free-facts.json', import.meta.url), 'utf8')), store, new Date().toISOString().slice(0, 10));
if (!list.length) { console.log('Nothing to renew.'); process.exit(0); }
const today = new Date().toISOString().slice(0, 10);
const toolsUrl = new URL('../public/assets/tools.js', import.meta.url), factsUrl = new URL('../data/free-facts.json', import.meta.url);
const lines = readFileSync(toolsUrl, 'utf8').split('\n');
const facts = JSON.parse(readFileSync(factsUrl, 'utf8'));
const done = [];
for (const r of list) {
  const i = lines.findIndex(l => new RegExp(`^\\[${JSON.stringify(r.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')},\\s*${JSON.stringify(r.repo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')},`).test(l));
  const e = facts.find(f => f.repo === r.repo);
  if (i < 0 || !e || e.lastChecked !== r.from) { console.error(`${r.name}: not found or changed since the check, skipped`); continue; }
  // the facts' date is written lastChecked:"..." (unquoted key); a first result's is "lastChecked":"..." and is left alone
  const before = lines[i];
  lines[i] = before.replace(new RegExp(`([,{])lastChecked:"${r.from}"`), `$1lastChecked:"${today}"`);
  if (lines[i] === before) { console.error(`${r.name}: no lastChecked to move, skipped`); continue; }
  e.lastChecked = today;
  done.push(r);
}
writeFileSync(toolsUrl, lines.join('\n'));
writeFileSync(factsUrl, JSON.stringify(facts, null, 2) + '\n');
console.log(`## ${done.length} tools: "Docs checked" moved to ${today}\n\nEvery official page behind each of these was read this week and shows exactly the text it showed when a person last checked the tool's facts, so the facts still match the docs.\n\n${done.map(r => `- ${r.name} (was ${r.from})`).join('\n')}`);
