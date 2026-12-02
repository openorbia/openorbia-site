#!/usr/bin/env node
// Download the logo of each Launch List tool whose GitHub owner is an organization (its avatar is the project's logo) into
// public/logos/<slug>.<png|jpg|webp>, and write public/assets/logos.js with the ones we have. Tools owned by a personal
// account keep the letter tile: a person's profile photo is not a tool logo, unless the project ships its own app icon in its
// repository (REPO_ICONS below). The images are served from openorbia.com, so a visitor's browser never asks GitHub for them.
//
//   node scripts/fetch-logos.mjs            fetch logos that are missing, keep the ones already there
//   node scripts/fetch-logos.mjs --refresh  fetch them all again
//
// Run it after adding tools to public/assets/tools.js, then commit public/logos/ and public/assets/logos.js and deploy.

import { writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// tools.js imports logos.js, so it has to exist before tools.js can be read
const logosFile = join(root, 'public', 'assets', 'logos.js');
// create it only when missing, in one step (flag wx), so there is no gap between checking and writing
try { writeFileSync(logosFile, 'export const LOGOS = {};\n', { flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
const { ROWS, slugOf } = await import('../public/assets/tools.js');
const dir = join(root, 'public', 'logos');
const refresh = process.argv.includes('--refresh');
const TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };   // never SVG: it can carry script
const MAX_BYTES = 200_000;
const headers = { 'user-agent': 'openorbia-site fetch-logos', accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

// Projects owned by a person that ship their own app icon: slug -> the PNG's path in the repository (default branch). Only PNG,
// checked by its signature, downloaded from raw.githubusercontent.com.
export const REPO_ICONS = {
  'krita-ai-diffusion': 'ai_diffusion/icons/logo-128.png',    // the plugin's own icon
  buzz: 'share/icons/io.github.chidiwilliams.Buzz.png',         // the app icon its Linux packages use
};
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function repoIcon(name, repo, path) {
  const url = new URL(`https://raw.githubusercontent.com/${repo}/HEAD/${path}`);
  const img = await fetch(url, { headers: { 'user-agent': headers['user-agent'] } });
  const bytes = Buffer.from(await img.arrayBuffer());
  if (!img.ok || bytes.length > MAX_BYTES || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    console.error(`${name}: ${path} is not a usable PNG (${img.status}, ${bytes.length} bytes)`); process.exitCode = 1; return null;
  }
  return bytes;
}

mkdirSync(dir, { recursive: true });
const have = Object.fromEntries(readdirSync(dir).map(f => [f.replace(/\.[a-z]+$/, ''), f]));
const logos = {};
let fetched = 0, skipped = 0;

for (const [name, repo] of ROWS) {
  const slug = slugOf(name), owner = repo.split('/')[0];
  if (!refresh && have[slug]) { logos[slug] = `/logos/${have[slug]}`; continue; }
  if (String(repo).startsWith('web:')) continue;   // closed source: only a logo already in public/logos/
  if (Object.hasOwn(REPO_ICONS, slug)) {
    const bytes = await repoIcon(name, repo, REPO_ICONS[slug]);
    if (!bytes) continue;
    if (have[slug] && have[slug] !== `${slug}.png`) rmSync(join(dir, have[slug]), { force: true });
    writeFileSync(join(dir, `${slug}.png`), bytes);
    logos[slug] = `/logos/${slug}.png`;
    fetched++;
    continue;
  }
  const u =await fetch(`https://api.github.com/users/${encodeURIComponent(owner)}`, { headers });
  if (!u.ok) { console.error(`${name}: GitHub answered ${u.status} for ${owner}`); process.exitCode = 1; continue; }
  const user = await u.json();
  if (user.type !== 'Organization') { skipped++; continue; }
  // only ever download from GitHub's avatar host, over https
  let avatar = null;
  try { avatar = new URL(user.avatar_url); } catch { /* not a URL */ }
  if (!avatar || avatar.protocol !== 'https:' || avatar.hostname !== 'avatars.githubusercontent.com') {
    console.error(`${name}: avatar is not on avatars.githubusercontent.com`); process.exitCode = 1; continue;
  }
  avatar.searchParams.set('s', '128');
  const img = await fetch(avatar);
  const ext = TYPES[(img.headers.get('content-type') || '').split(';')[0]];
  const bytes = Buffer.from(await img.arrayBuffer());
  if (!img.ok || !ext || bytes.length > MAX_BYTES) { console.error(`${name}: not a usable image (${img.status}, ${img.headers.get('content-type')}, ${bytes.length} bytes)`); process.exitCode = 1; continue; }
  if (have[slug] && have[slug] !== `${slug}.${ext}`) rmSync(join(dir, have[slug]), { force: true });
  writeFileSync(join(dir, `${slug}.${ext}`), bytes);
  logos[slug] = `/logos/${slug}.${ext}`;
  fetched++;
}

const sorted = Object.fromEntries(Object.entries(logos).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(logosFile,
  `// Generated by scripts/fetch-logos.mjs: the tools whose logo is in public/logos/ (organization avatars from GitHub, or a project's own app icon). Do not edit by hand.\n` +
  `export const LOGOS = ${JSON.stringify(sorted, null, 1).replace(/\n\s*/g, ' ')};\n`);
console.log(`${Object.keys(sorted).length} logos (${fetched} fetched now), ${skipped} tools owned by a person keep the letter tile.`);
