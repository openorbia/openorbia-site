// The white theme (scripts/build-theme.mjs, public/assets/theme.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { outputs, lightCss } from '../scripts/build-theme.mjs';
import { layout } from '../lib/layout.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('the white theme files are built from the current styles (npm run build:theme)', () => {
  for (const [file, text] of Object.entries(outputs())) assert.equal(read(file), text, file);
});

test('every rule is scoped to the white theme, so the blue one cannot change', () => {
  const css = lightCss(':root{--bg:#05070f}a,b:hover{color:#eef2ff}@media (max-width:1px){p{color:#fff;margin:0}}');
  assert.match(css, /^html\[data-theme="light"\]\{--bg:hsla\(/);
  assert.match(css, /html\[data-theme="light"\] a,html\[data-theme="light"\] b:hover\{color:/);
  assert.ok(!css.includes('margin'));
});

test('pages load the switch and the white styles', () => {
  const pages = { server: layout({ title: 't', description: 'd', path: '/faq/', body: '' }), home: read('public/index.html'), 404: read('public/404.html') };
  for (const [name, html] of Object.entries(pages)) {
    assert.ok(html.includes('/assets/theme.js?v='), name);
    assert.ok(html.includes(name === 'home' ? '/assets/theme-light-home.css?v=' : '/assets/theme-light.css?v='), name);
  }
});
