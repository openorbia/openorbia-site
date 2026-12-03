#!/usr/bin/env node
// Review sheet for new /submit/ rows (see lib/submissions-review.js): read-only, prints Markdown for the founder.
//
//   node ops/scripts/submissions-review.mjs                       (reads status = 'new' rows from the live database, at most 5)
//   node ops/scripts/submissions-review.mjs --input rows.json     (a saved copy of the wrangler JSON output, no database needed)
//   node ops/scripts/submissions-review.mjs --limit 3 --out C:\private\sheet.md
//
// The database read uses your own `npx wrangler login`, selects only the columns in COLUMNS (never the maker's name or email) and is a
// plain SELECT. Keep the sheet outside this repository. A row's status is never changed: marking it is a separate decision of yours.

import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEW_SQL, parseRows, reviewRow, renderSheet } from '../../lib/submissions-review.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : ''; };

let text;
if (opt('--input')) text = readFileSync(opt('--input'), 'utf8');
else {
  try {
    text = execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['wrangler', 'd1', 'execute', 'openorbia-db', '--remote', '--json', '--command', process.platform === 'win32' ? `"${NEW_SQL(opt('--limit'))}"` : NEW_SQL(opt('--limit'))],   // Windows runs npx.cmd through a shell, which splits an unquoted argument; the SQL has no quote or shell characters (see the test)
      { encoding: 'utf8', cwd: root, shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { console.error(`Could not read the database. Run this in a terminal where \`npx wrangler login\` has been done (or CLOUDFLARE_API_TOKEN is set), or pass --input with a saved copy of the rows.\n${String(e.stdout || e.stderr || e.message).slice(0, 300)}`); process.exit(1); }
}

// the existing duplicate check (ops/scripts/dedupe.mjs): where, if anywhere, this tool is already listed or launching
const listedIn = row => {
  let out = '';
  try { out = execFileSync(process.execPath, [join(root, 'ops', 'scripts', 'dedupe.mjs'), row.url, row.tool_name].filter(Boolean), { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || ''); }
  return [...new Set(out.split('\n').flatMap(l => (l.split(' -> ')[1] || '').split('; ')).filter(w => w && w !== 'new'))];
};

const rows = parseRows(text).slice(0, 5);
const items = [];
for (const r of rows) items.push(await reviewRow(r, { listedIn }));
const md = renderSheet(items);
if (opt('--out')) writeFileSync(opt('--out'), md);
console.log(md);
