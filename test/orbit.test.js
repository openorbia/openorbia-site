// The week's launches in orbit beside the clock on /launches/ (lib/pages.js orbitHtml): decorative, CSS only, still with reduced motion.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orbitHtml } from '../lib/pages.js';

const launches = Array.from({ length: 20 }, (_, i) => ({ slug: `t${i}`, name: `Tool ${i}`, category: 'biz' }));

test('the orbit shows up to 14 launches on two rings, hidden from screen readers, and nothing for fewer than 3', () => {
  const html = orbitHtml(launches);
  assert.ok(html.startsWith('<div class="orbit" aria-hidden="true">'));
  assert.equal((html.match(/class="orbit-dot"/g) || []).length, 14);
  assert.ok(html.includes('orbit-ring r1') && html.includes('orbit-ring r2'));
  assert.ok(html.includes('style="--a:0deg"'));
  assert.equal(orbitHtml(launches.slice(0, 2)), '');
  assert.ok(!/<script/.test(html));
});

test('the orbit turns with CSS only and stands still with reduced motion', () => {
  const css = readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8');
  assert.ok(css.includes('@keyframes orbit-turn'));
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.orbit-ring,.orbit-dot .logo{animation:none}}'));
});
