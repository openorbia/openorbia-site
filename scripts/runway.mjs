#!/usr/bin/env node
// Prints the Launch Week runway, and writes <out> with an issue body when fewer than WARN_WEEKS upcoming weeks are filled.
//   node scripts/runway.mjs [out.md]
import { readFileSync, writeFileSync } from 'node:fs';
import { runway, runwayIssue } from '../lib/runway.js';

const r = runway(JSON.parse(readFileSync(new URL('../data/launches.json', import.meta.url), 'utf8')).launches);
console.log(`runway: ${r.filled} filled weeks, through ${r.lastFilled}; first without a full lineup: ${r.firstEmpty}`);
if (r.warn && process.argv[2]) writeFileSync(process.argv[2], runwayIssue(r));
