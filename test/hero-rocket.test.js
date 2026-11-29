// The rocket after "take off." on the homepage: drawn by CSS (.hero h1::after), so the headline markup stays plain text
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

test('the rocket is CSS decoration: the headline stays plain text, the image is an inline SVG with no script, and it rests for reduced motion', () => {
  assert.ok(home.includes('<h1>Where free AI tools <em>take off</em>.</h1>'));
  const rule = home.match(/\.hero h1::after\{[^}]*\}/)[0];
  assert.ok(rule.includes('content:""'), 'no text, so screen readers read nothing extra');
  const svg = decodeURIComponent(rule.match(/url\("data:image\/svg\+xml,([^"]+)"\)/)[1]);
  assert.ok(svg.startsWith("<svg xmlns='http://www.w3.org/2000/svg'"));
  assert.ok(!/script|on[a-z]+=|href/i.test(svg), 'nothing active in the SVG');
  assert.match(home, /@media \(prefers-reduced-motion:no-preference\)\{\.hero h1::after\{animation:liftoff/);
});
