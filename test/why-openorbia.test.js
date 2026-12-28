import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderWhy, QUESTIONS, TAGLINE } from '../lib/why-openorbia.js';
import { STATIC_DIRS } from '../lib/static-pages.js';
import { STATIC_PATHS } from '../lib/seo.js';
import { TOOLS } from '../public/assets/tools.js';

const html = renderWhy();

test('/why-openorbia/ gives the tagline, the tool count from the Launch List and seven questions, each linking to its proof', () => {
  assert.match(html, new RegExp(TAGLINE.replace(/[.]/g, '\\.')));
  assert.ok(html.includes(`<b>${TOOLS.length}</b>`));
  assert.equal(QUESTIONS.length, 7);
  for (const [, , , href] of QUESTIONS) assert.ok(html.includes(`href="${href}"`), href);
});

test('it names no other site: the page is about OpenOrbia’s own rules, so it never makes a claim about a competitor', () => {
  const text = html.replace(/<[^>]+>/g, ' ');
  for (const name of ['Product Hunt', 'Futurepedia', 'Toolify', 'FutureTools', 'AlternativeTo', 'There’s An AI', "There's An AI", 'Launch Llama', 'EveryAI', 'Dang']) {
    assert.ok(!text.includes(name), name);
  }
});

test('it is a static page in the sitemap, and the homepage hero carries the tagline and links to it', () => {
  assert.ok(STATIC_DIRS.includes('why-openorbia'));
  assert.ok(STATIC_PATHS.includes('/why-openorbia/'));
  const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.ok(home.includes('Free AI tools, <span class="grad">verified</span>. The catch, spelled out. Rankings nobody can buy.'));
  assert.ok(home.includes('<a href="/why-openorbia/">How we’re different</a>'));
});
