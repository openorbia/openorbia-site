#!/usr/bin/env node
// Tells search engines which pages changed in a production deploy, with IndexNow (https://www.indexnow.org/documentation).
// One request to the global endpoint reaches every participating engine (Bing, Yandex, Naver, Seznam.cz, Yep, Amazon), so Bing's
// index, which AI search assistants also draw on, picks up a new or rechecked tool within days instead of waiting for a crawl.
//
//   node scripts/indexnow.mjs --base <dir>     compare this checkout's sitemap with the one built from <dir> (the last deployed
//                                              commit) and submit only what changed
//   node scripts/indexnow.mjs --all            submit every page in the sitemap (only after a site-wide change, such as the move
//                                              to www: IndexNow's FAQ allows that "after a migration or redesign")
//   --dry-run                                  print the list, send nothing
//
// "Changed" means: a page added to or removed from the sitemap, or a page whose <lastmod> moved (a tool page's facts were rechecked).
// IndexNow asks for changed URLs only ("Do not resubmit unchanged URLs"), so pages without a lastmod are sent only when they are new
// or removed. Launch pages come from the database at request time and are not in this comparison; the sitemap covers them.
// The key is public by design: search engines read it from https://www.openorbia.com/<key>.txt to confirm we own the site.

import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';

// The key is read from its file in public/ (the one <key>.txt whose content is its own name), so it is written in one place and the
// secret scan, which can't know this key is public on purpose, has nothing to flag.
export function findKey(dir = fileURLToPath(new URL('../public/', import.meta.url))) {
  const keys = readdirSync(dir).filter(n => /^[a-zA-Z0-9-]{8,128}\.txt$/.test(n))
    .map(n => n.slice(0, -4)).filter(k => readFileSync(join(dir, `${k}.txt`), 'utf8').trim() === k);
  if (keys.length !== 1) throw new Error(`Expected one IndexNow key file in public/, found ${keys.length}`);
  return keys[0];
}

export const KEY = findKey();
export const HOST = 'www.openorbia.com';
export const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
export const ENDPOINT = 'https://api.indexnow.org/indexnow';
export const MAX_URLS = 10000;   // "You can submit up to 10,000 URLs per post"

// IndexNow's response codes (documentation, "Response format")
export const RESPONSES = {
  200: 'OK: URLs submitted successfully',
  202: 'Accepted: URLs received, key validation pending',
  400: 'Bad request: invalid format',
  403: 'Forbidden: key not valid (key file not found, or the key is not in it)',
  422: 'Unprocessable Entity: URLs do not belong to the host, or the key does not match the protocol',
  429: 'Too Many Requests (potential spam)',
};

// <loc> -> <lastmod> ('' when there is none) from a sitemap
export function sitemapEntries(xml) {
  const map = new Map();
  for (const [, body] of String(xml).matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = (/<loc>([^<]+)<\/loc>/.exec(body) || [])[1];
    if (loc) map.set(loc.replaceAll('&amp;', '&'), (/<lastmod>([^<]+)<\/lastmod>/.exec(body) || [])[1] || '');
  }
  return map;
}

// The URLs to submit: added, removed, or with a different lastmod. Sorted, so a run is easy to read.
export function changedUrls(before, after) {
  const out = new Set();
  for (const [loc, mod] of after) if (!before.has(loc) || before.get(loc) !== mod) out.add(loc);
  for (const loc of before.keys()) if (!after.has(loc)) out.add(loc);
  return [...out].sort();
}

export function payloads(urls) {
  const own = urls.filter(u => u.startsWith(`https://${HOST}/`));
  const out = [];
  for (let i = 0; i < own.length; i += MAX_URLS) out.push({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: own.slice(i, i + MAX_URLS) });
  return out;
}

// The sitemap a checkout would serve, without the database (no launch pages)
async function sitemapOf(dir) {
  const { sitemapXml } = await import(pathToFileURL(join(resolve(dir), 'lib/seo.js')).href);
  return sitemapEntries(sitemapXml());
}

async function main(argv) {
  const all = argv.includes('--all'), dryRun = argv.includes('--dry-run');
  const baseAt = argv.indexOf('--base'), base = baseAt >= 0 ? argv[baseAt + 1] : null;
  if (!all && !base) { console.error('Give --base <dir> (the last deployed checkout) or --all.'); return 2; }
  const here = fileURLToPath(new URL('..', import.meta.url));
  const after = await sitemapOf(here);
  const urls = all ? [...after.keys()].sort() : changedUrls(await sitemapOf(base), after);
  console.log(`${urls.length} URL(s) to submit${all ? ' (all pages in the sitemap)' : ' (changed since the last deploy)'}`);
  for (const u of urls) console.log(`  ${u}`);
  if (!urls.length || dryRun) return 0;

  // The key file must be live first, or IndexNow answers 403
  const live = await fetch(KEY_LOCATION).then(r => (r.ok ? r.text() : '')).catch(() => '');
  if (live.trim() !== KEY) { console.error(`The key file ${KEY_LOCATION} is not live yet; nothing sent.`); return 1; }

  let failed = false;
  for (const body of payloads(urls)) {
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
    console.log(`IndexNow answered ${res.status}: ${RESPONSES[res.status] || res.statusText}`);
    if (res.status !== 200 && res.status !== 202) failed = true;
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
