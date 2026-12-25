// /map/ (lib/orbit-map.js): every tool in the directory is a star linking to its tool page, in one of the systems, and the page
// works without JavaScript (an SVG of links and plain lists), with its script in public/assets.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderMap, mapLayout, SYSTEMS, systemOf, W, H } from '../lib/orbit-map.js';
import { TOOLS } from '../public/assets/tools.js';
import { STATIC_PATHS } from '../lib/seo.js';

test('every tool is on the map once, as a link to its tool page, inside the map', () => {
  const systems = mapLayout();
  const stars = systems.flatMap(s => s.tools);
  assert.equal(stars.length, TOOLS.length);
  assert.equal(new Set(stars.map(s => s.tool.slug)).size, TOOLS.length);
  for (const { x, y } of stars) assert.ok(x > 0 && x < W && y > 0 && y < H, `star at ${x},${y} is inside the map`);
  const html = renderMap();
  for (const t of TOOLS) assert.ok(html.includes(`class="om-star${t.localAI ? ' local' : ''}" href="/tool/${t.slug}/"`), t.slug);
});

test('each tool joins the system of its first job topic; every system has tools', () => {
  for (const s of mapLayout()) assert.ok(s.tools.length > 0, `${s.name} has tools`);
  assert.equal(SYSTEMS.length, 9);
  assert.ok(SYSTEMS.includes(systemOf(TOOLS[0])));
});

test('the page: in the sitemap, linked from /tools/, the plain lists for no-JS, and no inline script', () => {
  const html = renderMap();
  assert.ok(STATIC_PATHS.includes('/map/'));
  assert.ok(readFileSync(new URL('../lib/tools-page.js', import.meta.url), 'utf8').includes('<a href="/map/">'));
  assert.equal((html.match(/<details class="om-list"/g) || []).length, SYSTEMS.length);
  assert.match(html, /<script src="\/assets\/orbit-map\.js\?v=[^"]+" defer><\/script>/);
  assert.ok(!html.toLowerCase().includes('<script>'), 'no inline script');
  assert.ok(html.includes(`<title>Orbit map of ${TOOLS.length} free AI tools | OpenOrbia</title>`));
});
