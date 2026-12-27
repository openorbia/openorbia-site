import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mapRedirect } from '../functions/map/index.js';
import { STATIC_PATHS } from '../lib/seo.js';

test('/map/ (retired 2026-12-27) sends visitors to /tools/ for good, keeping the query', () => {
  const r = mapRedirect(new Request('https://www.openorbia.com/map/'));
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), '/tools/');
  assert.equal(mapRedirect(new Request('https://www.openorbia.com/map?q=notes')).headers.get('location'), '/tools/?q=notes');
});

test('the orbit map is gone: no page in the sitemap, no link on /tools/, no script or styles left', () => {
  assert.ok(!STATIC_PATHS.includes('/map/'));
  assert.ok(!existsSync(new URL('../public/assets/orbit-map.js', import.meta.url)));
  assert.ok(!existsSync(new URL('../lib/orbit-map.js', import.meta.url)));
  const css = readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.om-|\.tp-map/);
  assert.doesNotMatch(readFileSync(new URL('../lib/tools-page.js', import.meta.url), 'utf8'), /href="\/map\/"/);
});
