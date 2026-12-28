// Weekly dead-link watch (lib/link-check.js): reads every page in the live sitemap, collects the links to other websites and
// checks each once. Read-only: GET for our pages, HEAD (or GET when a server mishandles HEAD) for the links, never more than one
// request at a time to the same host. A link that looks dead is tried again a few minutes later, so a blip is not reported.
//
//   node scripts/check-links.mjs                        check everything, print the report
//   node scripts/check-links.mjs --report out.md        also write the report (cut to fit in a GitHub issue) to a file
//   node scripts/check-links.mjs --pages 20             only the first 20 sitemap pages (a quick try)
//   BASE_URL=https://... node scripts/check-links.mjs   another copy of the site (a preview)
//
// In GitHub Actions it sets the step outputs `dead` (a number) and `summary`.

import { writeFileSync, appendFileSync, readFileSync } from 'node:fs';
import { sitemapUrls } from './check-live.mjs';
import { USER_AGENT, externalLinks, linkPages, classify, retryWithGet, notChecked, buildReport, capReport, looksLikeNetworkTrouble } from '../lib/link-check.js';

const args = process.argv.slice(2);
const value = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const base = process.env.BASE_URL || 'https://www.openorbia.com';
const reportFile = value('--report');
const pageLimit = Number(value('--pages')) || Infinity;
const RECHECK_AFTER_MS = Number(process.env.RECHECK_AFTER_MS ?? 180000);
const TIMEOUT_MS = 20000;
const HOSTS_AT_ONCE = 8;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function pool(items, n, fn) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}

// 1. our pages
const xml = await (await fetch(new URL('/sitemap.xml', base), { headers: { 'user-agent': USER_AGENT } })).text();
// launch pages too: once a launch names its /tool/ page as canonical it leaves the sitemap, but it is still a page people (and
// crawlers such as Ahrefs) reach, so its links are checked as well
const launchUrls = JSON.parse(readFileSync(new URL('../data/launches.json', import.meta.url), 'utf8')).launches.map(l => new URL(`/launch/${l.slug}/`, base).href);
const pageUrls = [...new Set([...sitemapUrls(xml, base), ...launchUrls])].slice(0, pageLimit);
console.log(`Reading ${pageUrls.length} pages from ${base}`);
const pages = await pool(pageUrls, 4, async page => {
  try {
    const res = await fetch(page, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { page, links: res.ok ? externalLinks(await res.text()) : [] };
  } catch { return { page, links: [] }; }
});
const where = linkPages(pages);
console.log(`${where.size} links to other websites`);

// 2. the links, one request at a time per host
async function probe(url) {
  const once = async method => {
    try {
      const res = await fetch(url, { method, redirect: 'follow', headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*;q=0.8' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (method === 'GET') res.body?.cancel().catch(() => {});
      return { status: res.status };
    } catch (e) {
      const code = e?.cause?.code || e?.code || (e?.name === 'TimeoutError' ? 'timeout' : e?.name || 'error');
      return { status: 0, code };
    }
  };
  let r = await once('HEAD');
  if (retryWithGet(r.status) && r.code !== 'ENOTFOUND') r = await once('GET');
  return { ...r, status: r.status, result: classify(r), detail: r.status ? `HTTP ${r.status}` : r.code };
}
const byHost = new Map();
for (const url of where.keys()) { const h = new URL(url).hostname; if (!byHost.has(h)) byHost.set(h, []); byHost.get(h).push(url); }
const results = new Map();
await pool([...byHost.entries()], HOSTS_AT_ONCE, async ([host, urls]) => {
  for (const url of urls) {
    if (notChecked(host)) { results.set(url, { status: 'skipped', detail: 'not checked' }); continue; }
    const r = await probe(url);
    results.set(url, { status: r.result, detail: r.detail });
  }
});

// 3. dead ones again, a few minutes later
const maybe = [...results].filter(([, r]) => r.status === 'dead').map(([u]) => u);
if (maybe.length) {
  console.log(`${maybe.length} look dead; checking them again in ${Math.round(RECHECK_AFTER_MS / 1000)} s`);
  await sleep(RECHECK_AFTER_MS);
  await pool(maybe, 4, async url => { const r = await probe(url); if (r.result !== 'dead') results.set(url, { status: r.result, detail: r.detail }); });
}

const rows = [...results].map(([url, r]) => ({ url, ...r, pages: where.get(url) }));
const date = new Date().toISOString().slice(0, 10);
const md = buildReport(rows, { date, pageCount: pageUrls.length });
console.log(md);
if (reportFile) writeFileSync(reportFile, capReport(md));
const dead = rows.filter(r => r.status === 'dead').length;
const checked = rows.filter(r => r.status !== 'skipped').length;
if (looksLikeNetworkTrouble(dead, checked)) {
  console.error(`${dead} of ${checked} links failed at once: that is the network here, not the links. No report this run.`);
  process.exit(2);
}
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `dead=${dead}\nsummary=${dead} dead link${dead === 1 ? '' : 's'}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
