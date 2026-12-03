// /tools/ futuristic touches: the lit search bar, the tilting cards, the holographic orb (lib/tools-page.js, public/assets/tools-fx.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToolsPage, orbitTools } from '../lib/tools-page.js';
import STARS from '../data/stars.json' with { type: 'json' };

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = file('public/assets/launch.css');
const js = file('public/assets/tools-fx.js');

test('the page has the lit search field, a live status line, a decorative orb and the script', () => {
  const html = renderToolsPage();
  assert.ok(html.includes('<div class="tp-field"><input id="q" name="q" type="search"'));
  assert.ok(html.includes('<p class="tp-live" id="tp-live" role="status" aria-live="polite"></p>'));
  assert.match(html, /<div class="tp-orb" aria-hidden="true">/);
  assert.ok(html.includes('<div class="tp-floor" aria-hidden="true"></div>'), 'a decorative grid floor');
  assert.ok(!html.includes('tp-planet') && !html.includes('tp-orbit') && html.split('class="tp-moon"').length - 1 === 6, 'six logo moons rolling through open space: no planet, no ring, no box');
  assert.match(css, /\.tp-hero\{text-align:center;/, 'the heading stays centred');
  assert.match(html, /<script type="module" src="\/assets\/tools-fx\.js\?v=[0-9a-f]+"><\/script>/);
  assert.ok(html.includes('<form class="tp-search" action="/tools/" method="get" role="search">'), 'the form still submits to the server');
});

test('the script has no network code and writes text only; the tilt is mouse-only and off for reduced motion', () => {
  const code = js.split('\n').filter(l => !l.trim().startsWith('/*') && !l.trim().startsWith('*')).join('\n');
  assert.doesNotMatch(code, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|localStorage|document\.cookie/);
  assert.ok(js.includes("prefers-reduced-motion:no-preference") && js.includes("(hover:hover) and (pointer:fine)") && js.includes("e.pointerType !== 'mouse'"));
});

test('motion stops for reduced motion, touch gets no tilt, the orb shows only on wide screens, and hidden cards really hide', () => {
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.tp-field::before,\.tp-field::after\{animation:none\}/);
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{\.tp-floor\{animation:tpFloor/, 'the floor only moves when motion is welcome');
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{\n  \.tp-sat\{transform:none;animation:tpAcross/, 'the moons only orbit when motion is welcome');
  assert.ok(css.includes('translateX(calc(var(--rx) * 1vw * sin(var(--p) * 360deg)))'), 'for reduced motion each moon sits still at its place on the ellipse');
  assert.match(css, /@media \(hover:none\),\(pointer:coarse\)\{\.tp-card\{transform:none\}/);
  assert.match(css, /\.tp-orb\{display:none\}\n@media \(min-width:1100px\)\{\n  @supports/);
  assert.ok(css.includes('.tp-card[hidden]{display:none}'));
});

test('the moons are the six most-starred tools on GitHub (their own count, data/stars.json), each with its own logo, in star order', () => {
  const tools = orbitTools();
  assert.equal(tools.length, 6);
  const stars = tools.map(t => STARS.stars[t.repo]);
  assert.deepEqual(stars, [...stars].sort((a, b) => b - a));
  assert.ok(stars.every(n => n >= 1000), 'every moon is a tool with thousands of stars');
  const html = renderToolsPage();
  for (const t of tools) assert.ok(html.includes(`<img class="tp-moon" src="${t.logo}"`), t.slug);
  assert.equal(new Set(tools.map(t => t.slug)).size, 6);
});

test('the moons roll behind the text and never past the edge of the screen (no sideways scroll)', () => {
  const orb = css.match(/\.tp-orb\{display:block;[^}]*\}/)[0];
  assert.ok(orb.includes('z-index:-1') && orb.includes('pointer-events:none') && orb.includes('overflow:clip'), 'behind the text, never in the way of a click, clipped');
  assert.ok(orb.includes('width:96vw') && orb.includes('margin-left:-48vw'));
  const rx = [...css.matchAll(/--rx:(\d+)/g)].map(m => Number(m[1]));
  assert.equal(rx.length, 2);
  assert.ok(rx.every(r => r <= 44), `the widest slide (${rx.join(', ')} vw) plus a moon fits inside 48vw each side at 1100px and wider`);
});
