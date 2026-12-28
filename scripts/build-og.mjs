#!/usr/bin/env node
// Draws the share card of every tool page: public/og/tool/<slug>.jpg (1200 x 630, JPEG), and records each card's fingerprint in
// data/og-cards.json (see lib/og-cards.js). Only cards whose inputs changed are redrawn; cards of tools no longer listed are removed.
// Needs Playwright with Chromium, which is not a dependency of the site: run it where Playwright is installed.
//
//   node scripts/build-og.mjs          (npm run build:og)       --all redraws every card

import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { TOOLS } from '../public/assets/tools.js';
import { cardInputs, cardFingerprint } from '../lib/og-cards.js';
import { CATEGORY_COLORS } from '../lib/html.js';
import { MARK } from '../lib/layout.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'og', 'tool'), manifestPath = join(root, 'data', 'og-cards.json');
const all = process.argv.includes('--all');
const { chromium } = createRequire(import.meta.url)('playwright');

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// fonts and logos go in as data: URLs (a page set with setContent cannot load file: URLs)
const dataUrl = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const font = name => dataUrl(join(root, 'public', 'assets', 'fonts', name), 'font/woff2');
const FONTS = { sora: font('sora-v17-latin.woff2'), plex: font('ibm-plex-sans-v23-latin.woff2'), mono: font('jetbrains-mono-v24-latin.woff2') };
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const initial = name => ([...name.trim()][0] || '?').toUpperCase();

function html(tool) {
  const i = cardInputs(tool), [a, b] = CATEGORY_COLORS[tool.category] || CATEGORY_COLORS.biz;
  const logo = i.logo && existsSync(join(root, 'public', i.logo))
    ? `<img class="lg" src="${dataUrl(join(root, 'public', i.logo), TYPES[i.logo.split('.').pop()])}" alt="">`
    : `<span class="lg ini" style="background:linear-gradient(135deg,${a},${b})">${esc(initial(i.name))}</span>`;
  const size = i.name.length > 24 ? 54 : i.name.length > 16 ? 62 : i.name.length > 11 ? 76 : 88;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Sora;font-weight:400 800;src:url(${FONTS.sora}) format("woff2")}
@font-face{font-family:Plex;font-weight:100 700;src:url(${FONTS.plex}) format("woff2")}
@font-face{font-family:Mono;font-weight:500;src:url(${FONTS.mono}) format("woff2")}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;background:#070a18;color:#eef2ff;font-family:Plex,sans-serif;position:relative}
body:before{content:"";position:absolute;inset:0;background:radial-gradient(700px 420px at 92% 0%,rgba(122,77,255,.28),transparent 70%),radial-gradient(600px 380px at 0% 100%,rgba(47,184,160,.16),transparent 70%)}
.w{position:absolute;inset:64px 72px 56px;display:flex;flex-direction:column}
.top{display:flex;align-items:center;gap:26px}
.lg{width:112px;height:112px;border-radius:26px;object-fit:contain;background:#fff;flex:none;box-shadow:0 10px 30px rgba(0,0,0,.35)}
.ini{display:flex;align-items:center;justify-content:center;font:800 56px Sora,sans-serif;color:#fff}
.k{font:500 22px Mono,monospace;letter-spacing:.16em;text-transform:uppercase;color:${a};border:2px solid ${a}55;border-radius:999px;padding:10px 20px}
h1{font:800 ${size}px/1.05 Sora,sans-serif;letter-spacing:-.02em;margin-top:40px;max-width:1050px;overflow-wrap:anywhere}
h1 em{font-style:normal;background:linear-gradient(90deg,#8fa6ff,#b38bff);-webkit-background-clip:text;color:transparent}
p{font-size:34px;line-height:1.35;color:#c9d2ee;margin-top:22px;max-width:1040px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ft{margin-top:auto;display:flex;align-items:center;justify-content:space-between;border-top:2px solid rgba(255,255,255,.1);padding-top:26px}
.br{display:flex;align-items:center;gap:14px;font:800 38px Sora,sans-serif}.br svg{width:58px;height:58px}.br b{color:#8fa6ff}
.ck{font:500 21px Mono,monospace;color:#9aa6c8;text-align:right;line-height:1.5}
</style></head><body><div class="w">
<div class="top">${logo}<span class="k">${esc(i.audience)}</span></div>
<h1>Is ${esc(i.name)} <em>free</em>?</h1>
<p>${esc(i.description)}</p>
<div class="ft"><div class="br">${MARK.replace(/width="96" height="96"/, 'width="58" height="58"')}<span>Open<b>Orbia</b></span></div><div class="ck">The free tier, the card and the catch<br>checked against the official docs</div></div>
</div></body></html>`;
}

// read in one step (no exists-then-read check): no manifest yet = draw everything
let old = {};
try { old = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { /* first run */ }
const next = {}, todo = [];
for (const t of TOOLS) {
  const fp = cardFingerprint(t);
  next[t.slug] = fp;
  if (all || old[t.slug] !== fp || !existsSync(join(out, `${t.slug}.jpg`))) todo.push(t);
}
mkdirSync(out, { recursive: true });
const keep = new Set(TOOLS.map(t => `${t.slug}.jpg`));
for (const f of readdirSync(out)) if (!keep.has(f)) rmSync(join(out, f));

if (todo.length) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const t of todo) {
    await page.setContent(html(t), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(out, `${t.slug}.jpg`), type: 'jpeg', quality: 70 });
  }
  await browser.close();
}
writeFileSync(manifestPath, JSON.stringify(Object.fromEntries(Object.entries(next).sort()), null, 1) + '\n');
console.log(`share cards: ${todo.length} drawn, ${TOOLS.length} listed`);
