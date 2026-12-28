#!/usr/bin/env node
// Read-only audit of every page in the live sitemap (or a preview): only GET and HEAD requests, never a form post.
//
//   node scripts/audit-live.mjs                                   https://www.openorbia.com
//   BASE_URL=https://pr-92.openorbia.pages.dev node scripts/audit-live.mjs [--report file.md]
//
// For each URL in /sitemap.xml it checks: HTTP 200; a title and a meta description; one canonical link that points at the page itself;
// exactly one <h1>; every <img> has an alt attribute; no duplicate titles. It then HEADs every internal link and image the pages use
// (once each) and fails on any that is not answered. Too-long titles and descriptions and a missing social image are listed as notes,
// not failures. It prints a Markdown report and exits 1 on any failure. The Deploy workflow runs it after a production deploy and opens
// an issue when it fails; it never changes anything.

import { sample, sampleSize } from '../lib/d1-budget.js';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BATCH = 8;
const UA = 'openorbia-audit-live (read-only)';

// One page's facts from its HTML (pure, so a test can feed it HTML)
export function readPage(url, status, html = '') {
  const g = re => (html.match(re) || [])[1] || '';
  const links = [...html.matchAll(/<a [^>]*href="([^"#?]*)[^"]*"/g)].map(m => m[1]).filter(h => h.startsWith('/') && !h.startsWith('//'));
  const imgs = [...html.matchAll(/<img [^>]*src="([^"]+)"/g)].map(m => m[1]).filter(h => h.startsWith('/'));
  return {
    url, status, title: g(/<title>([^<]*)<\/title>/), desc: g(/<meta name="description" content="([^"]*)"/), canonical: g(/<link rel="canonical" href="([^"]*)"/),
    h1: (html.match(/<h1[\s>]/g) || []).length, og: /property="og:image"/.test(html), noAlt: (html.match(/<img (?![^>]*\balt=)[^>]*>/g) || []).length,
    noindex: /<meta name="robots" content="[^"]*noindex/.test(html), links, imgs,
  };
}

// Failures and notes from the pages and the broken internal targets (pure)
export function analyze(pages, brokenTargets = []) {
  const fail = [], note = [];
  const titles = {};
  for (const p of pages) {
    if (p.status !== 200) { fail.push(`${p.url}: HTTP ${p.status}`); continue; }
    if (!p.title) fail.push(`${p.url}: no title`);
    if (!p.desc) fail.push(`${p.url}: no meta description`);
    if (p.canonical !== p.url) fail.push(`${p.url}: canonical is ${p.canonical || 'missing'}`);
    if (p.h1 !== 1) fail.push(`${p.url}: ${p.h1} h1 elements (want 1)`);
    if (p.noAlt) fail.push(`${p.url}: ${p.noAlt} image(s) without alt`);
    if (p.title) (titles[p.title] ||= []).push(p.url);
    if (p.title.length > 65) note.push(`${p.url}: title is ${p.title.length} characters`);
    if (p.desc.length > 170) note.push(`${p.url}: description is ${p.desc.length} characters`);
    if (!p.og) note.push(`${p.url}: no og:image`);
  }
  for (const [t, urls] of Object.entries(titles)) if (urls.length > 1) fail.push(`duplicate title "${t}": ${urls.slice(0, 3).join(', ')}`);
  for (const [path, status, from] of brokenTargets) fail.push(`${path}: ${status} (linked from ${from})`);
  return { fail, note };
}

export const report = (base, count, targets, { fail, note }) => [
  `# Live audit of ${base}`, '', `${count} pages from the sitemap, ${targets} internal links and images.`, '',
  fail.length ? `## ${fail.length} failure(s)\n\n${fail.map(f => `- ${f}`).join('\n')}` : '## No failures',
  note.length ? `\n## ${note.length} note(s)\n\n${note.slice(0, 40).map(f => `- ${f}`).join('\n')}${note.length > 40 ? `\n- and ${note.length - 40} more` : ''}` : '', '',
].join('\n');

// A request that fails on the network or answers 5xx is tried up to twice more, a second and a half apart: one dropped connection
// among hundreds of requests is not a broken page (it opened a false alarm on 2026-12-03). A real 404 is answered at once, never retried.
export async function getWithRetry(url, init, { fetchImpl = fetch, wait = ms => new Promise(r => setTimeout(r, ms)), tries = 3 } = {}) {
  for (let n = 1; ; n++) {
    try {
      const r = await fetchImpl(url, init);
      if (r.status < 500 || n >= tries) return r;
    } catch (e) { if (n >= tries) throw e; }
    await wait(1500);
  }
}

const pool = async (items, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]); })); };

async function main() {
  const base = (process.env.BASE_URL || 'https://www.openorbia.com').replace(/\/$/, '');
  const out = process.argv.includes('--report') ? process.argv[process.argv.indexOf('--report') + 1] : '';
  const headers = { 'user-agent': UA };
  const sitemap = await (await fetch(`${base}/sitemap.xml`, { headers })).text();
  // sitemap URLs name the production host; a preview is audited on its own host
  const all = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  // when the day's D1 allowance is running low (SITEMAP_SAMPLE, lib/d1-budget.js): a sample of pages, and only links to files
  // (images, styles, scripts), which never read the database
  const sampleN = sampleSize(process.env);
  const urls = sampleN ? sample(all, sampleN) : all;
  if (sampleN) console.log(`D1 allowance low today: auditing ${urls.length} of ${all.length} sitemap pages, and links to files only.`);
  if (!urls.length) { console.error('The sitemap has no URLs.'); process.exit(1); }
  const pages = [], from = new Map();
  await pool(urls, BATCH, async u => {
    const target = u.replace(/^https?:\/\/[^/]+/, base);
    let r;
    try { r = await getWithRetry(target, { headers, redirect: 'manual' }); } catch { pages.push(readPage(u, 'unreachable')); return; }
    const p = readPage(u, r.status, r.status === 200 ? await r.text() : '');
    pages.push(p);
    for (const h of [...p.links, ...p.imgs]) (from.get(h) || from.set(h, u).get(h));
  });
  // a link to a sitemap page was just fetched above: reuse that status instead of asking the site again (each launch page read
  // counts its week's upvotes in D1, and the free plan's daily reads are limited)
  const seen = new Map(pages.map(p => [new URL(p.url).pathname, p.status]));
  const broken = [];
  for (const [path, status] of seen) if (from.has(path) && !(Number(status) >= 200 && Number(status) < 300)) broken.push([path, status, from.get(path)]);
  // with a sample (the day's D1 allowance is low): only links to files (images, styles, scripts), which never read the database
  const isFile = path => /\.[a-z0-9]{2,5}$/i.test(path.split(/[?#]/)[0]);
  await pool([...from.keys()].filter(path => !seen.has(path) && (!sampleN || isFile(path))), 10, async path => {
    try { const r = await getWithRetry(base + path, { method: 'HEAD', headers, redirect: 'manual' }); if (r.status >= 300) broken.push([path, r.status, from.get(path)]); } catch { broken.push([path, 'unreachable', from.get(path)]); }
  });
  const result = analyze(pages, broken);
  const md = report(base, pages.length, from.size, result);
  console.log(md);
  if (out) writeFileSync(out, md);
  process.exit(result.fail.length ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
