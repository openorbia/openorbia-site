#!/usr/bin/env node
// Weekly digest DRAFT (see lib/weekly-digest.js): the tools added and the Free facts changed in the last 7 days, as Markdown.
//
//   node ops/scripts/weekly-digest.mjs [--days 7] [--out C:\private\digest.md]
//
// It only reads data/free-ai-index.json. It sends nothing and changes nothing: you edit the draft and send it yourself, with the unsubscribe link.

import { readFileSync, writeFileSync } from 'node:fs';
import { digestData, renderDigest } from '../../lib/weekly-digest.js';

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : ''; };
const days = Number(opt('--days')) > 0 ? Number(opt('--days')) : 7;
const index = JSON.parse(readFileSync(new URL('../../data/free-ai-index.json', import.meta.url), 'utf8'));
const md = renderDigest(digestData(index.entries, { days }));
if (opt('--out')) writeFileSync(opt('--out'), md);
console.log(md);
