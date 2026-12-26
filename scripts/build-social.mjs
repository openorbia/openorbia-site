#!/usr/bin/env node
// The Monday social kit: draws 1080x1350 images (the closed week's winners, and the new week's lineup) and writes the post texts for
// X and LinkedIn into an output folder. Nothing is posted. Run by .github/workflows/social-kit.yml, which reads the winners from
// https://www.openorbia.com/api/winners (one request) and opens an issue with the kit; needs Playwright, which is not a site dependency.
//
//   node scripts/build-social.mjs <out-dir> [winners.json]

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { launchOpensAt } from '../lib/time.js';
import { MARK } from '../lib/layout.js';
import { CATEGORY_COLORS } from '../lib/html.js';
import { nextLineup, postTexts } from '../lib/social-kit.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [out = join(root, 'social-kit'), winnersFile] = process.argv.slice(2);
const winners = winnersFile && existsSync(winnersFile) ? JSON.parse(readFileSync(winnersFile, 'utf8')) : null;
const launches = JSON.parse(readFileSync(join(root, 'data', 'launches.json'), 'utf8')).launches;
const lineup = nextLineup(launches, launchOpensAt);
const bySlug = Object.fromEntries(launches.map(l => [l.slug, l]));

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dataUrl = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const font = n => dataUrl(join(root, 'public', 'assets', 'fonts', n), 'font/woff2');
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const logo = (slug, size) => {
  const l = bySlug[slug], f = l && l.logo_url && join(root, 'public', l.logo_url);
  if (f && existsSync(f) && TYPES[f.split('.').pop()]) return `<img class="lg" style="width:${size}px;height:${size}px" src="${dataUrl(f, TYPES[f.split('.').pop()])}" alt="">`;
  const [a, b] = CATEGORY_COLORS[(l && l.category) || 'biz'] || CATEGORY_COLORS.biz;
  return `<span class="lg ini" style="width:${size}px;height:${size}px;font-size:${size / 2}px;background:linear-gradient(135deg,${a},${b})">${esc(((l && l.name) || '?')[0].toUpperCase())}</span>`;
};

const page = inner => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Sora;font-weight:400 800;src:url(${font('sora-v17-latin.woff2')})}
@font-face{font-family:Plex;font-weight:100 700;src:url(${font('ibm-plex-sans-v23-latin.woff2')})}
@font-face{font-family:Mono;font-weight:500;src:url(${font('jetbrains-mono-v24-latin.woff2')})}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;overflow:hidden;background:#070a18;color:#eef2ff;font-family:Plex,sans-serif;position:relative}
body:before{content:"";position:absolute;inset:0;background:radial-gradient(800px 600px at 95% 0%,rgba(122,77,255,.32),transparent 70%),radial-gradient(700px 520px at 0% 100%,rgba(47,184,160,.18),transparent 70%)}
.w{position:absolute;inset:80px 76px 70px;display:flex;flex-direction:column}
.k{font:500 24px Mono,monospace;letter-spacing:.18em;text-transform:uppercase;color:#8fa6ff}
h1{font:800 84px/1.02 Sora,sans-serif;letter-spacing:-.02em;margin-top:22px}h1 em{font-style:normal;background:linear-gradient(90deg,#8fa6ff,#b38bff);-webkit-background-clip:text;color:transparent}
.lg{border-radius:22px;object-fit:contain;background:#fff;flex:none;display:inline-flex;align-items:center;justify-content:center;font-family:Sora;font-weight:800;color:#fff}
.rows{display:grid;gap:22px;margin-top:54px}
.row{display:flex;align-items:center;gap:26px;border:2px solid rgba(255,255,255,.09);border-radius:26px;padding:24px 28px;background:rgba(255,255,255,.03)}
.row .c{font:500 20px Mono,monospace;letter-spacing:.14em;text-transform:uppercase}
.row b{display:block;font:800 40px/1.1 Sora,sans-serif;margin-top:6px}.row span{display:block;color:#b9c3e3;font-size:24px;margin-top:6px}
.row .v{margin-left:auto;text-align:right;font:800 46px Sora,sans-serif}.row .v small{display:block;font:500 18px Mono,monospace;color:#9aa6c8;letter-spacing:.1em}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:26px 18px;margin-top:56px}
.cell{display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}.cell b{font:700 22px/1.15 Sora,sans-serif;max-width:200px;overflow-wrap:anywhere}
.ft{margin-top:auto;display:flex;align-items:center;justify-content:space-between;border-top:2px solid rgba(255,255,255,.1);padding-top:28px}
.br{display:flex;align-items:center;gap:14px;font:800 40px Sora,sans-serif}.br b{color:#8fa6ff}
.ck{font:500 22px Mono,monospace;color:#9aa6c8;text-align:right;line-height:1.5}
</style></head><body><div class="w">${inner}<div class="ft"><div class="br">${MARK.replace(/width="96" height="96"/, 'width="62" height="62"')}<span>Open<b>Orbia</b></span></div><div class="ck">openorbia.com<br>free tiers checked against the docs</div></div></div></body></html>`;

const images = [];
if (winners && winners.week && winners.categories.length) {
  images.push(['1-winners.png', page(`<span class="k">Launch Week ${winners.week} · final results</span><h1>This week's <em>winners</em></h1><div class="rows">${
    winners.categories.map(c => { const [a] = CATEGORY_COLORS[c.category] || CATEGORY_COLORS.biz; const l = c.launches[0];
      return `<div class="row">${logo(l.slug, 104)}<div><span class="c" style="color:${a}">${esc(c.category_name)}${c.tied ? ' · tied' : ''}</span><b>${esc(c.launches.map(x => x.name).join(' & '))}</b><span>${esc(l.tagline)}</span></div><div class="v">${l.votes}<small>UPVOTES</small></div></div>`; }).join('')}</div>`)]);
}
if (lineup) {
  const shown = lineup.launches.slice(0, 16), more = lineup.launches.length - shown.length;
  images.push(['2-lineup.png', page(`<span class="k">Launch Week ${lineup.week} · voting is open</span><h1><em>${lineup.launches.length}</em> free AI tools launch this week</h1><div class="grid">${
    shown.map(l => `<div class="cell">${logo(l.slug, 120)}<b>${esc(l.name)}</b></div>`).join('')}</div>${more ? `<p style="margin-top:28px;font-size:28px;color:#b9c3e3">and ${more} more</p>` : ''}`)]);
}

mkdirSync(out, { recursive: true });
if (images.length) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const [name, html] of images) { await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: join(out, name) }); }
  await browser.close();
}
const { x, linkedin } = postTexts(winners, lineup);
writeFileSync(join(out, 'post.md'), `# Social kit\n\nNothing has been posted. Download the images, check the text, then post it yourself.\n\n## X (one post each)\n\n${x.map(t => '```\n' + t + '\n```').join('\n\n')}\n\n## LinkedIn\n\n\`\`\`\n${linkedin}\n\`\`\`\n`);
console.log(`social kit: ${images.map(i => i[0]).join(', ') || 'no images'} and post.md in ${out}`);
