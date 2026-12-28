#!/usr/bin/env node
// Check that every listed tool's own site answers (its website, or its GitHub repository when it has none), and save the result in
// data/site-status.json for the "Site up" line on tool pages (lib/site-status.js).
//
//   node scripts/check-sites.mjs        (npm run check:sites)   run by the Monday data refresh, which opens a pull request
//
// HEAD first, GET when a server mishandles HEAD, one request at a time per host, our checker's user agent. A run where many sites
// fail at once is the runner's network, not the web: the file is then left as it was.

import { writeFileSync } from 'node:fs';
import { TOOLS } from '../public/assets/tools.js';
import { USER_AGENT, retryWithGet, looksLikeNetworkTrouble } from '../lib/link-check.js';
import { siteState, siteUrl } from '../lib/site-status.js';

const TIMEOUT_MS = 20000, HOSTS_AT_ONCE = 8;

async function probe(url) {
  const once = async method => {
    try {
      const res = await fetch(url, { method, redirect: 'follow', headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*;q=0.8' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (method === 'GET') res.body?.cancel().catch(() => {});
      return { status: res.status };
    } catch (e) {
      return { status: 0, code: e?.cause?.code || e?.code || (e?.name === 'TimeoutError' ? 'timeout' : 'error') };
    }
  };
  let r = await once('HEAD');
  if (retryWithGet(r.status) && r.code !== 'ENOTFOUND') r = await once('GET');
  return r;
}

const byHost = new Map();
for (const t of TOOLS) {
  const url = siteUrl(t);
  if (!url) continue;
  const host = new URL(url).hostname;
  if (!byHost.has(host)) byHost.set(host, []);
  byHost.get(host).push({ slug: t.slug, url });
}
const sites = {};
const hosts = [...byHost.values()];
let next = 0;
await Promise.all(Array.from({ length: HOSTS_AT_ONCE }, async () => {
  while (next < hosts.length) {
    for (const { slug, url } of hosts[next++]) sites[slug] = siteState(await probe(url));
  }
}));

const down = Object.values(sites).filter(s => s === 'down').length, total = Object.keys(sites).length;
if (looksLikeNetworkTrouble(down, total)) {
  console.error(`${down} of ${total} sites failed at once: the runner's network, not the web. data/site-status.json is unchanged.`);
  process.exit(0);
}
const sorted = Object.fromEntries(Object.entries(sites).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(new URL('../data/site-status.json', import.meta.url), `${JSON.stringify({ checkedOn: new Date().toISOString().slice(0, 10), sites: sorted }, null, 2)}\n`);
console.log(`Checked ${total} sites: ${Object.values(sites).filter(s => s === 'up').length} up, ${down} down, ${total - down - Object.values(sites).filter(s => s === 'up').length} unsure.`);
