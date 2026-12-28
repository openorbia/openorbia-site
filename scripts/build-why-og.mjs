#!/usr/bin/env node
// Draws the share card of /why-openorbia/: public/og/why-openorbia.png (1200 x 630), the tagline from lib/why-openorbia.js.
// Needs Playwright with Chromium, which is not a dependency of the site: run it where Playwright is installed, after changing TAGLINE.
//
//   node scripts/build-why-og.mjs

import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { MARK } from '../lib/layout.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = req('playwright')); } catch { ({ chromium } = createRequire(`${process.env.PLAYWRIGHT_ROOT || '/usr/lib/node_modules'}/`)('playwright')); }
const font = name => `data:font/woff2;base64,${readFileSync(join(root, 'public', 'assets', 'fonts', name)).toString('base64')}`;

const html = `<!doctype html><html><head><style>
@font-face{font-family:Sora;src:url(${font('sora-v17-latin.woff2')})}
@font-face{font-family:Plex;src:url(${font('ibm-plex-sans-v23-latin.woff2')})}
@font-face{font-family:Mono;src:url(${font('jetbrains-mono-v24-latin.woff2')})}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;overflow:hidden;color:#f1f4ff;font-family:Plex,sans-serif;position:relative;
  background:radial-gradient(900px 520px at 78% 30%,#2a1f7a 0%,#10123a 45%,#05060f 100%)}
.stars{position:absolute;inset:0;background-image:radial-gradient(1.5px 1.5px at 60px 80px,#fff 50%,transparent 51%),radial-gradient(1px 1px at 300px 40px,#cfe 50%,transparent 51%),radial-gradient(1px 1px at 520px 150px,#fff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 140px 520px,#9ff 50%,transparent 51%),radial-gradient(1px 1px at 700px 560px,#fff 50%,transparent 51%),radial-gradient(1px 1px at 1100px 90px,#fff 50%,transparent 51%);background-size:1200px 630px;opacity:.7}
.planet{position:absolute;right:70px;top:150px;width:270px;height:270px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#b9f6ff,#7c8cff 45%,#3b1c8f);box-shadow:0 0 120px rgba(124,140,255,.45)}
.ring{position:absolute;right:10px;top:245px;width:390px;height:80px;border-radius:50%;border:4px solid #8fd8ff;opacity:.75;transform:rotate(-16deg)}
.brand{position:absolute;left:72px;top:64px;display:flex;align-items:center;gap:14px;font:800 34px Sora}
.brand svg{width:52px;height:52px}.brand em{font-style:normal;background:linear-gradient(90deg,#8fa0ff,#c58bff);-webkit-background-clip:text;color:transparent}
.chip{position:absolute;left:72px;top:170px;font:600 18px Mono;letter-spacing:.18em;color:#7cf3ff;border:1px solid rgba(124,243,255,.45);border-radius:999px;padding:8px 18px}
h1{position:absolute;left:72px;top:240px;width:760px;font:800 58px/1.1 Sora;letter-spacing:-.02em}
h1 span{display:block}h1 .g{background:linear-gradient(90deg,#7cf3ff,#b48bff);-webkit-background-clip:text;color:transparent}
p{position:absolute;left:72px;bottom:58px;font-size:24px;color:#aab4e6}
</style></head><body><div class="stars"></div><div class="planet"></div><div class="ring"></div>
<div class="brand">${MARK}<span>Open<em>Orbia</em></span></div>
<div class="chip">HOW WE’RE DIFFERENT</div>
<h1><span>Free AI tools, <span class="g" style="display:inline">verified.</span></span><span>The catch, spelled out.</span><span>Rankings nobody can buy.</span></h1>
<p>openorbia.com/why-openorbia</p>
</body></html>`;

mkdirSync(join(root, 'public', 'og'), { recursive: true });
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(root, 'public', 'og', 'why-openorbia.png') });
await b.close();
console.log('Wrote public/og/why-openorbia.png');
