// /about/ redesign (2026-12-02): hero with the /tools/ floor and orb, a live numbers strip, the promise banner, the five checks, cards
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderAbout } from '../lib/about.js';
import { renderHowWeCheck, CHECKS } from '../lib/how-we-check.js';
import { TOOLS } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { MAIN_CATEGORIES } from '../lib/categories.js';

const html = renderAbout();

test('the hero is centred with the grid floor, no orbiting logos, and the h1 is unchanged', () => {
  assert.ok(html.includes('<section class="tp-hero about-hero" aria-labelledby="about-h">'));
  assert.ok(html.includes('<div class="tp-floor" aria-hidden="true"></div>') && !html.includes('tp-orb') && !html.includes('tp-moon'));
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  assert.ok(html.includes('About <em>OpenOrbia</em>.'));
});

test('the numbers strip is counted from our own data, never typed in', () => {
  const free = TOOLS.filter(t => !needsPaidService(t.facts)).length;
  const strip = html.slice(html.indexOf('<ul class="ab-stats"'), html.indexOf('</ul>', html.indexOf('<ul class="ab-stats"')));
  assert.equal((strip.match(/<li>/g) || []).length, 4);
  assert.ok(strip.includes(`<b>${TOOLS.length}</b>`) && strip.includes(`<b>${free}</b>`) && strip.includes(`<b>${MAIN_CATEGORIES.length}</b>`));
  assert.match(strip, /GitHub stars across the listed tools, as counted by GitHub, checked /);
});

test('the promise keeps its exact words in a banner, and the five checks match How we check', () => {
  assert.ok(html.includes('<section class="hwc-sec ab-promise" aria-labelledby="promise-h">'));
  assert.ok(html.includes('<p class="pledge">Zero pay-to-play rankings. Every tool must pass our free-tier verification before it can ever be listed or featured. No affiliate links.</p>'));
  assert.equal(CHECKS.length, 5);
  for (const [b, t] of CHECKS) { assert.ok(html.includes(`<li><b>${b}</b> ${t}</li>`), b); assert.ok(renderHowWeCheck().includes(`<li><b>${b}</b> ${t}</li>`), b); }
  assert.ok(html.includes('class="mk-list ab-find"'));
});
