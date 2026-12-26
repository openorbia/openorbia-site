// Who links to OpenOrbia (lib/backlink-check.js): reads the home page of each launch with its own website, once, and reports
// which ones link to openorbia.com. GET only, one request per site, 20 s timeout.
//
//   node scripts/check-backlinks.mjs                     print the report
//   node scripts/check-backlinks.mjs --report out.md     also write it (cut to fit in a GitHub issue)
//
// In GitHub Actions it sets the step outputs `linking` and `summary`, and writes the report to the run summary.
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { dueLaunches, linksBack, buildReport, buildListingsReport } from '../lib/backlink-check.js';
import { capReport, USER_AGENT } from '../lib/link-check.js';

const args = process.argv.slice(2);
const reportFile = (i => (i >= 0 ? args[i + 1] : undefined))(args.indexOf('--report'));
const { launches } = JSON.parse(readFileSync(new URL('../data/launches.json', import.meta.url), 'utf8'));
const due = dueLaunches(launches);
console.log(`Checking ${due.length} launch websites`);

async function pool(items, n, fn) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}

const rows = await pool(due, 6, async launch => {
  try {
    const res = await fetch(launch.website_url, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (!res.ok) return { launch, status: 'error', detail: `HTTP ${res.status}` };
    const r = linksBack(await res.text());
    return { launch, status: r.dofollow ? 'dofollow' : r.found ? 'nofollow' : 'none', detail: r.found ? r.where : '' };
  } catch (e) {
    return { launch, status: 'error', detail: e?.cause?.code || (e?.name === 'TimeoutError' ? 'timeout' : e?.name || 'error') };
  }
});

const { pages } = JSON.parse(readFileSync(new URL('../data/listed-on.json', import.meta.url), 'utf8'));
const listings = await pool(pages, 4, async page => {
  try {
    const res = await fetch(page.url, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (!res.ok) return { page, status: 'error', detail: `HTTP ${res.status}` };
    const r = linksBack(await res.text());
    return { page, status: r.dofollow ? 'dofollow' : r.found ? 'nofollow' : 'none', detail: r.found ? r.where : '' };
  } catch (e) {
    return { page, status: 'error', detail: e?.cause?.code || (e?.name === 'TimeoutError' ? 'timeout' : e?.name || 'error') };
  }
});

const md = buildReport(rows, { date: new Date().toISOString().slice(0, 10) }) + buildListingsReport(listings);
console.log(md);
if (reportFile) writeFileSync(reportFile, capReport(md));
const linking = rows.filter(r => r.status === 'dofollow').length;
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `linking=${linking}\nsummary=${linking} of ${rows.length} launch sites link back\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
