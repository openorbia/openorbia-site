#!/usr/bin/env node
// Draft docs-check of one submitted tool (see lib/docs-check.js): read-only, https only, prints a Markdown draft for the founder to verify.
//
//   node ops/scripts/docs-check.mjs https://github.com/you/tool
//   node ops/scripts/docs-check.mjs https://yourtool.com --maker maker.json --out C:\private\draft.md
//
// maker.json (optional) holds what the maker answered on /submit/: { "free_kind": "open_source|free_plan", "card_required": "no|yes|unknown",
// "paid_level": "none|optional|required", "license": "MIT" }. Keep it and the draft outside this repository: they come from a submission.
// The draft is not a decision and nothing here edits the listing, sends anything or runs the tool's code.

import { readFileSync, writeFileSync } from 'node:fs';
import { draftCheck, renderDraft } from '../../lib/docs-check.js';

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : ''; };
const link = args.find(a => /^https:\/\//i.test(a));
if (!link) { console.error('Usage: node ops/scripts/docs-check.mjs <https link> [--maker maker.json] [--out draft.md]'); process.exit(2); }
let maker = {};
if (opt('--maker')) { try { maker = JSON.parse(readFileSync(opt('--maker'), 'utf8')); } catch { console.error('Could not read the --maker file as JSON.'); process.exit(2); } }
try {
  const md = renderDraft(await draftCheck(link, { maker }));
  if (opt('--out')) writeFileSync(opt('--out'), md);
  console.log(md);
} catch (e) { console.error(e.message); process.exit(1); }
