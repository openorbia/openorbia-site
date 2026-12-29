#!/usr/bin/env node
// Builds the white theme from the dark (blue) one, so there is one set of styles to edit.
//
//   node scripts/build-theme.mjs     (npm run build:theme, then npm run stamp)
//
// It re-emits every color and background declaration under html[data-theme="light"] with the lightness flipped:
//   public/assets/launch.css      -> public/assets/theme-light.css       (server-rendered pages and 404)
//   public/index.html's <style>   -> public/assets/theme-light-home.css  (the homepage)
// Dark stays exactly as it was. public/assets/theme.js adds the switch. test/theme.test.js fails when a file is out of date.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LIGHT = 'html[data-theme="light"]';

// The switch itself, styled in both themes
const BUTTON = `.theme-btn{position:fixed;left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));z-index:60;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border:1px solid var(--line);border-radius:50%;background:var(--bg);color:var(--ink);box-shadow:0 4px 16px rgba(0,0,0,.25);cursor:pointer}
.theme-btn svg{width:20px;height:20px;fill:currentColor}
.nav .theme-btn{position:static;flex:none;width:38px;height:38px;box-shadow:none}
/* phones: a floating button covers the search box and cards, so it sits under the header and scrolls away with it */
@media (max-width:820px){header{position:relative}header:has(.mm.open)>.theme-btn{visibility:hidden}header>.theme-btn{position:absolute;left:auto;right:14px;bottom:auto;top:100%;z-index:1;width:40px;height:40px;box-shadow:none}}
.theme-btn .t-moon,${LIGHT} .theme-btn .t-sun{display:none}
${LIGHT} .theme-btn .t-moon{display:block}
${LIGHT}{color-scheme:light}
html footer{padding-bottom:calc(74px + env(safe-area-inset-bottom))}
`;

// What a mechanical flip gets wrong, fixed by hand. Added after the generated rules, so these win.
const POLISH = `${LIGHT} body{background-image:none}
${LIGHT} .why-ex li{background:#fff}
${LIGHT} .why-ex .why-catch{background:#fff6e5;border-color:#f2c77a}
${LIGHT} .why-ex .why-catch span{color:#8a5300}
${LIGHT} .tp-vf a{color:#fff}
${LIGHT}{--bg:#f4f6fb}
${LIGHT} body{background-color:#f4f6fb}
${LIGHT} .btn.ghost,${LIGHT} #hs-q,${LIGHT} .badge,${LIGHT} .mkbar,${LIGHT} .ft-ask,${LIGHT} .week,${LIGHT} .trust-list,${LIGHT} .join{background:#fff}
${LIGHT} .mkbar,${LIGHT} .ft-ask,${LIGHT} .week,${LIGHT} .trust-list,${LIGHT} .join,${LIGHT} .cat,${LIGHT} .flow-col li{box-shadow:0 1px 2px rgba(15,20,35,.04),0 4px 14px rgba(15,20,35,.04)}
${LIGHT} .hero-sky,${LIGHT} .hero-pad{display:none}
${LIGHT} .o3-planet{background:radial-gradient(circle at 32% 28%,#fff 0,#c9d5ff 14%,#6a88ff 46%,#5443d6 78%,#3b2fa6 100%);box-shadow:0 18px 40px rgba(64,72,190,.25)}
${LIGHT} .o3-planet::after{box-shadow:inset -9px -11px 22px rgba(24,18,96,.35),inset 4px 5px 12px rgba(255,255,255,.35)}
${LIGHT} .o3-moon.has-logo{background:#fff}
${LIGHT} .flow-wire .t{stroke:rgba(15,20,35,.22)}
${LIGHT} .flow-col li{border-color:rgba(15,20,35,.18)}
${LIGHT} .flow-wire .p{stroke:#0891b2;filter:drop-shadow(0 0 3px rgba(8,145,178,.55))}
${LIGHT} .flow-c .p{stroke:#f59e0b;filter:drop-shadow(0 0 3px rgba(245,158,11,.6))}
${LIGHT} .flow-reactor .ring,${LIGHT} .flow-reactor .dots,${LIGHT} .flow-reactor .pulse{stroke:#0891b2}
${LIGHT} .mark linearGradient[id$="R"] stop{stop-color:#2f5be8}
${LIGHT} .mark linearGradient[id$="R"] stop+stop{stop-color:#1e3fae}
/* the headline gradient keeps the dark screen's periwinkle -> blue -> violet (a shade deeper so it reads on white), instead of the
   flipped pure blue -> purple */
${LIGHT} h1 em,${LIGHT} .grad,${LIGHT} .hwc h1 em,${LIGHT} .lboard-hero h1 em,${LIGHT} .lw-intro h1 em,${LIGHT} .mk-hero h1 em,${LIGHT} .dir-promo-code,${LIGHT} .yay-card h2,${LIGHT} .sf-findings b{background:linear-gradient(90deg,#7d94ff,#5b7cff 45%,#8f63ff);-webkit-background-clip:text;background-clip:text;color:transparent}
${LIGHT} .dir-promo-code{text-shadow:none}
${LIGHT} .ab-stats b{background:linear-gradient(90deg,#2bb5d6,#7d94ff 50%,#8f63ff);-webkit-background-clip:text;background-clip:text;color:transparent}
${LIGHT} .pvotes{color:#3b4258}  /* the medal tints are pale on white; the count reads in ink (the founder's audit, 2026-12-29) */
${LIGHT} .medal-gold{background:radial-gradient(circle at 35% 30%,#fff3b0,#ffd84d 55%,#e0a91c);box-shadow:0 1px 3px rgba(160,110,0,.35),inset 0 0 0 1px rgba(160,110,0,.25)}
${LIGHT} .medal-silver{background:radial-gradient(circle at 35% 30%,#ffffff,#d5dbec 55%,#9aa4c0);box-shadow:0 1px 3px rgba(15,20,35,.2),inset 0 0 0 1px rgba(15,20,35,.12)}
${LIGHT} .medal-bronze{background:radial-gradient(circle at 35% 30%,#ffd9b8,#e0915a 55%,#a85f2e);box-shadow:0 1px 3px rgba(120,60,20,.3),inset 0 0 0 1px rgba(120,60,20,.2)}
${LIGHT} .res-rank.medal{color:#1a1300}
${LIGHT} .hof-entry.hof-first{border:1.5px solid transparent;background:linear-gradient(135deg,rgba(29,60,255,.06),rgba(91,29,255,.04)) padding-box,linear-gradient(#fff,#fff) padding-box,linear-gradient(90deg,#7d94ff,#5b7cff 45%,#8f63ff) border-box;box-shadow:0 4px 16px rgba(45,40,220,.08)}
${LIGHT} .hof-meta .res-votes,${LIGHT} .hof-date{background:linear-gradient(90deg,#4a6bff,#7a4dff);-webkit-background-clip:text;background-clip:text;color:transparent}
${LIGHT} .hof-meta .res-votes{font-weight:700}
${LIGHT} .hof-cat{box-shadow:0 1px 2px rgba(15,20,35,.04),0 4px 14px rgba(15,20,35,.04)}
/* "Verified maker" on tool pages and the claim page: colors that read on white */
${LIGHT} .tg.vmk{color:#0e7490;border-color:rgba(14,116,144,.4);background:#ecfeff}
${LIGHT} .claim-done{color:#047857}
/* "Need help?" bubble: a white panel with the brand header kept */
${LIGHT} .hb-panel{background:#fff;border-color:#dfe4f2;box-shadow:0 24px 60px rgba(15,20,35,.18)}
${LIGHT} .hb-head{background:radial-gradient(ellipse at 20% 0,rgba(255,255,255,.22),transparent 70%),linear-gradient(135deg,#3a55d9,#7a4dff)}
${LIGHT} .hb-orb,${LIGHT} .hb-dot{background:radial-gradient(circle at 34% 30%,#fff,#dfe6ff 45%,#9fb2ff)}
${LIGHT} .hb-orb i{border-color:rgba(255,255,255,.7)}
${LIGHT} .hb-btn{background:linear-gradient(135deg,#4562f0,#8a5cf5);color:#fff}
${LIGHT} .hb-x{background:rgba(255,255,255,.2);color:#fff}
${LIGHT} .hb-head h2{color:#fff}
${LIGHT} .hb-head p{color:#eef1ff}
${LIGHT} .hb-a summary{color:#141a33}
${LIGHT} .hb-a p{color:#3b4566}
${LIGHT} .hb-a a{color:#3a55d9}
${LIGHT} .hb-find,${LIGHT} .hb-ask textarea,${LIGHT} .hb-ask input[type=email]{background:#fff;color:#141a33;border-color:#cfd6ea}
${LIGHT} .hb-ask{background:#f3f8ff;border-color:#cfe0f5}
${LIGHT} .hb-msg.ok{color:#047857}
${LIGHT} .hb-msg.err{color:#b42318}
/* "Site up" on tool pages: a green that reads on white */
${LIGHT} .tg.up{color:#047857;border-color:rgba(4,120,87,.35)}
${LIGHT} .up-dot{background:#10b981;box-shadow:none}
/* the "You're in orbit" screen after a submission: the week tile stays a dark square with a white number; cyan and yellow deepen to read on white */
${LIGHT} .ok-week .sq{background:#0b1030;border-color:#0b1030}
${LIGHT} .ok-week .sq b{color:#fff}
${LIGHT} .ok-week .sq small{color:#7fe7ff}
${LIGHT} .ok-next h3{color:#0e7490}
${LIGHT} .ok-tick{stroke:#fff;filter:drop-shadow(0 0 4px rgba(15,20,60,.5))}
/* the planets and moons (the "Stuck?" card, "You're in orbit", the launch-page orbit, the other forms' celebration) keep the brand's
   own colors on white, the same lilac planet and gold moon as on dark, instead of the darkened versions the converter makes */
${LIGHT} .stuck-planet{background:radial-gradient(circle at 34% 30%,#c9d6ff,#7d93ff 38%,#5b5fe0 70%,#2a2c7a);box-shadow:inset -8px -10px 18px rgba(10,12,40,.45),0 0 22px rgba(124,147,255,.45)}
${LIGHT} .yay-planet{background:radial-gradient(circle at 34% 30%,#d9e2ff,#7d93ff 38%,#5b5fe0 70%,#2a2c7a);box-shadow:inset -10px -12px 22px rgba(10,12,40,.45),0 0 34px rgba(124,147,255,.6)}
${LIGHT} .stuck-moon,${LIGHT} .lift-moon,${LIGHT} .yay-moon{background:radial-gradient(circle at 35% 35%,#fff6c2,#ffd84d 60%,#d49a00);box-shadow:0 0 10px rgba(230,170,0,.7)}
${LIGHT} .stuck-ring,${LIGHT} .lift-ring{border-color:rgba(34,184,214,.95);border-left-color:transparent;border-bottom-color:rgba(34,184,214,.4);box-shadow:0 0 10px rgba(34,184,214,.35)}
${LIGHT} .lift-done .lift-ring{border-color:rgba(212,154,0,.85);border-left-color:transparent;border-bottom-color:rgba(212,154,0,.35);box-shadow:0 0 10px rgba(212,154,0,.3)}
/* the power-up's lightning stays electric on white: blue, violet and amber strokes with a glow, and a cyan flash (not gray cracks) */
${LIGHT} .ok-bolts .yay-bolt{stroke:#2f54ff;filter:drop-shadow(0 0 3px #7fe7ff) drop-shadow(0 0 8px #5b7cff)}
${LIGHT} .ok-bolts .yay-bolt2{stroke:#7c3aed;filter:drop-shadow(0 0 3px #c4b5fd) drop-shadow(0 0 8px #a07bff)}
${LIGHT} .ok-bolts .ok-bolt3{stroke:#f59e0b;filter:drop-shadow(0 0 3px #fde68a) drop-shadow(0 0 8px #ffb800)}
${LIGHT} .stuck-orb i.ok-flash{background:radial-gradient(circle,rgba(127,231,255,.6),rgba(91,124,255,.16) 22%,transparent 52%)}
${LIGHT} .ok-tool .st{color:#a16207;border-color:rgba(161,98,7,.4);background:#fefce8}
${LIGHT} .ok-tool .st::before{background:#ca8a04;box-shadow:none}
${LIGHT} .ok-next li i{background:#fff;color:#0e7490;border-color:#22b8d6}
${LIGHT} .ok-next li.done i{background:#22b8d6;color:#fff}
/* the maker's checklist on /submit/status/: the current step keeps its color on white */
${LIGHT} .checklist .ck-now i{border-color:#0e7490;color:#0e7490}
${LIGHT} .checklist .ck-wait i{border-color:#ca8a04;color:#a16207}
${LIGHT} .checklist a{color:#3b4fd8}
/* "already listed" on /submit/: the amber note stays amber on white */
${LIGHT} .lookup-dup{background:#fffbeb;border-color:#f5c451}
`;

function toHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, Math.min(1, s), l];
}

// The white screen is meant to be flat and neutral: white panels, thin grey lines, near-black text, and color only on accents.
const GREY_LINE = [15, 20, 35];

function flip(prop, [r, g, b, a]) {
  let [h, s, l] = toHsl(r, g, b);
  const line = /^(border|outline|--line)/.test(prop), fill = /^(background|--bg|--surface)/.test(prop);
  if (line && a < 0.5 && l > 0.5) return `rgba(${GREY_LINE},${+Math.min(0.26, a * 1.15).toFixed(3)})`;   // grey, not blue, but clearly visible on white
  if (l < 0.22) { s = 0; l = 1; if (a > 0.3) a = 1; }                                        // page and panels: white
  else if (fill && a < 0.6 && s >= 0.55) { s = 0; l = 0.45; a = +(a * 0.2).toFixed(3); }     // colored washes: barely-there grey
  // accents: still the same hue, dark enough for WCAG AA text (4.5:1) on the light panels (#edeff3), measured 2026-12-25: yellow, green
  // and teal at 25% (30% gave 3.8-4.49:1), red and orange at most 32% (orange at 45% gave 2.65:1), blue and violet at most 50%
  else if (s >= 0.55 && l <= 0.85) l = h > 35 && h < 200 ? 0.25 : h <= 35 || h >= 330 ? Math.min(l, 0.32) : Math.min(l, 0.5);
  else if (l > 0.72) { l = Math.max(0.07, (1 - l) * 0.9 + 0.05); s = Math.min(s, 0.15); }     // pale text: near black
  else if (l > 0.5) { l = 0.4; s = Math.min(s, 0.08); }                                       // muted text: grey
  return `hsla(${Math.round(h)},${Math.round(s * 100)}%,${Math.round(l * 100)}%,${a})`;
}

const hex = v => {
  const x = v.length < 6 ? [...v].map(c => c + c).join('') : v;
  return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16)).concat(x.length === 8 ? Math.round(parseInt(x.slice(6), 16) / 2.55) / 100 : 1);
};
// rgb(var(--c) / .5) is left alone: its channels come from a custom property set elsewhere, and parsing "var(--c" as numbers
// wrote hsla(0,0%,NaN%,undefined) into the light theme (the podium on /launches/; the founder's audit, 2026-12-29)
const COLOR = /#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|rgba?\(((?:(?!var\()[^)])*)\)|(?<![-\w])(white|black)(?![-\w])/g;
const parse = (h, rgb, name) => (h ? hex(h) : name ? (name === 'white' ? [255, 255, 255, 1] : [0, 0, 0, 1])
  : rgb.split(/[\s,/]+/).filter(Boolean).map(Number).concat(1).slice(0, 4));

// A solid, saturated fill (a primary button): its white or dark label must not flip
const solidFill = decls => decls.some(([p, v]) => /^background(-color|-image)?$/.test(p) && [...v.matchAll(COLOR)].some(m => {
  const [r, g, b, a] = parse(m[1], m[2], m[3]), [, s, l] = toHsl(r, g, b);
  return a > 0.7 && s > 0.55 && l > 0.3 && l < 0.85;
}));

const THEMED = /^(--|color$|background|border|outline|box-shadow$|text-shadow$|fill$|stroke$|caret-color$|accent-color$|text-decoration-color$|-webkit-background-clip$|-webkit-text-fill-color$)/;

function value(prop, v) {
  if (/shadow$/.test(prop)) {          // shadows stay shadows, only softer
    return v.replace(COLOR, (all, h, rgb, name) => { const [r, g, b, a] = parse(h, rgb, name); return `rgba(${GREY_LINE},${+(a * 0.12).toFixed(3)})`; });
  }
  // the starfield is drawn with white dots inside a data: URL
  return v.split(/(url\((?:"[^"]*"|'[^']*'|[^)]*)\))/).map((part, i) => (i % 2 ? part.replaceAll('%23fff', '%234a5fb8')
    : part.replace(COLOR, (all, h, rgb, name) => flip(prop, parse(h, rgb, name))))).join('');
}

// split on `sep` outside quotes and brackets
function split(text, sep) {
  const out = []; let depth = 0, quote = '', last = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === sep && !depth) { out.push(text.slice(last, i)); last = i + 1; }
  }
  out.push(text.slice(last));
  return out;
}

// -> [{ head, body }] for one level of CSS
function rules(css) {
  const out = []; let depth = 0, quote = '', start = 0, open = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '{') { if (!depth++) open = i; }
    else if (c === '}') { if (!--depth) { out.push({ head: css.slice(start, open).trim(), body: css.slice(open + 1, i) }); start = i + 1; } }
    else if (c === ';' && !depth) start = i + 1;
  }
  return out;
}

const scope = sel => {
  const s = sel.trim();
  if (/^(:root|html)(?![-\w])/.test(s)) return s.replace(/^(:root|html)/, LIGHT);
  return `${LIGHT} ${s}`;
};

export function lightCss(css) {
  const walk = list => list.map(({ head, body }) => {
    if (/^@(media|supports)/.test(head)) { const inner = walk(rules(body)); return inner ? `${head}{\n${inner}}\n` : ''; }
    if (head.startsWith('@')) return '';
    const decls = split(body, ';').map(d => { const i = d.indexOf(':'); return i < 0 ? null : [d.slice(0, i).trim(), d.slice(i + 1).trim()]; })
      .filter(d => d && THEMED.test(d[0]));
    if (!decls.length) return '';
    const keepLabel = solidFill(decls);
    const text = decls.map(([p, v]) => `${p}:${keepLabel && p === 'color' ? v : value(p, v)}`).join(';');
    return `${split(head, ',').map(scope).join(',')}{${text}}\n`;
  }).join('');
  return walk(rules(css.replace(/\/\*[\s\S]*?\*\//g, '')));
}

const read = f => readFileSync(join(root, f), 'utf8').replace(/\r\n/g, '\n');
const HEAD = '/* Generated by scripts/build-theme.mjs (npm run build:theme). Do not edit by hand. */\n';

export const outputs = () => ({
  'public/assets/theme-light.css': HEAD + BUTTON + lightCss(read('public/assets/launch.css')) + POLISH,
  'public/assets/theme-light-home.css': HEAD + BUTTON + lightCss([...read('public/index.html').matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n')) + POLISH,
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [f, text] of Object.entries(outputs())) { writeFileSync(join(root, f), text); console.log(`${f}: ${text.length} bytes`); }
}
