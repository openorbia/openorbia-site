// npm run build:index -> data/free-ai-index.json, the version history behind the Free AI Index (lib/free-ai-index.js).
//
// It reads every version of public/assets/tools.js on this branch's first-parent history (what reached main, one step per merge),
// plus the working copy when it differs from HEAD, and keeps one version per day: the last one that day. For each day it records
// the tools added and removed, the Free facts that changed (old and new wording), how many tools were re-checked, and the counts
// the Index shows. Nothing is typed in: re-running it on the same history gives the same file. test/free-ai-index.test.js fails
// when tools.js changed and this was not re-run.
//
// A change here means our listing changed. It can be a correction or a re-check, not only a change the tool's maker made.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { indexCounts, diffVersions, toolsSourceHash } from '../lib/free-ai-index-data.js';

const ROOT = new URL('..', import.meta.url);
const FILE = 'public/assets/tools.js';
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const dir = mkdtempSync(join(tmpdir(), 'openorbia-index-'));
let n = 0;
// Load one version of tools.js as a module. Its only import is the logo map, which the Index does not use: replaced by an empty one.
async function loadTools(source) {
  const imports = source.match(/^import .*$/gm) || [];
  if (imports.some(l => !/^import \{ LOGOS \} from '\.\/logos\.js[^']*';$/.test(l))) throw new Error(`unexpected import in ${FILE}: ${imports.join(' ')}`);
  const path = join(dir, `tools-${n++}.mjs`);
  writeFileSync(path, source.replace(/^import \{ LOGOS \}.*$/m, 'const LOGOS = {};'));
  return (await import(pathToFileURL(path).href)).TOOLS;
}

try {
  const log = git('log', '--first-parent', '--reverse', '--format=%H %cd', '--date=short', '--', FILE).trim().split('\n').filter(Boolean);
  const versions = log.map(l => { const [sha, date] = l.split(' '); return { date, source: () => git('show', `${sha}:${FILE}`) }; });
  const working = readFileSync(new URL(FILE, ROOT), 'utf8');
  const head = git('show', `HEAD:${FILE}`);
  if (toolsSourceHash(working) !== toolsSourceHash(head)) versions.push({ date: new Date().toISOString().slice(0, 10), source: () => working });

  // the last version of each day
  const byDay = new Map();
  for (const v of versions) byDay.set(v.date, v);

  const entries = [];
  let prev = null;
  for (const [date, v] of byDay) {
    const tools = await loadTools(v.source());
    const diff = diffVersions(prev, tools);
    if (prev && !diff.added.length && !diff.removed.length && !diff.changed.length && !diff.rechecked) { prev = tools; continue; }
    entries.push({ date, ...diff, counts: indexCounts(tools, Date.parse(`${date}T12:00:00Z`)) });
    prev = tools;
  }

  const out = {
    about: 'Version history of the OpenOrbia Free AI Index, built by scripts/build-index.mjs from the history of public/assets/tools.js. A change means our listing changed (a correction, a re-check or a change by the maker), not necessarily the tool.',
    toolsHash: toolsSourceHash(working),
    entries,
  };
  writeFileSync(new URL('data/free-ai-index.json', ROOT), JSON.stringify(out, null, 1) + '\n');
  console.log(`data/free-ai-index.json: ${entries.length} versions, ${entries[0]?.date} to ${entries.at(-1)?.date}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
