#!/usr/bin/env node
// After a production deploy: every launch this deploy added to data/launches.json must have a working launch page. The sitemap check
// doesn't cover them (future weeks aren't in the sitemap yet), and the site loads new launches into the database by itself
// (lib/self-seed.js), where a refusal only shows in Cloudflare's logs. On 2026-12-27 a new category the live database didn't accept
// yet kept three new launches out, and every other check passed.
//
//   node scripts/check-launch-pages.mjs --base <folder with the last deployed commit checked out>
//
// Reads only: one GET per new launch page, retried a few times while the new deployment settles. Exits 1 if any page isn't 200.

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { newLaunchSlugs } from '../lib/launch-pages-check.js';

const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : '';
const SITE = process.env.BASE_URL || 'https://www.openorbia.com';
const read = dir => JSON.parse(readFileSync(join(dir, 'data', 'launches.json'), 'utf8'));
const here = read(new URL('..', import.meta.url).pathname);
const before = base && existsSync(join(base, 'data', 'launches.json')) ? read(base) : null;
if (!before) { console.log('No earlier deploy to compare with: no new launch pages to check.'); process.exit(0); }

const slugs = newLaunchSlugs(before, here);
if (!slugs.length) { console.log('This deploy added no launches.'); process.exit(0); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const failed = [];
for (const slug of slugs) {
  let status = 0;
  for (let attempt = 1; attempt <= 4 && status !== 200; attempt++) {
    if (attempt > 1) await sleep(20_000);
    try { status = (await fetch(`${SITE}/launch/${slug}/`, { redirect: 'manual', signal: AbortSignal.timeout(20_000) })).status; } catch { status = 0; }
  }
  console.log(`${status === 200 ? 'ok  ' : 'FAIL'} /launch/${slug}/ ${status}`);
  if (status !== 200) failed.push([slug, status]);
}
if (failed.length) {
  console.log(`\n${failed.length} of ${slugs.length} new launch page(s) don't load. Most likely the live database refused them: run the`);
  console.log('"Database upgrade" workflow in check mode to see if an upgrade is waiting (for example a new category).');
  process.exit(1);
}
console.log(`\nAll ${slugs.length} new launch pages load.`);
