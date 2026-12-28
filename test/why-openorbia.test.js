import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderWhy, QUESTIONS, TAGLINE } from '../lib/why-openorbia.js';
import { STATIC_DIRS } from '../lib/static-pages.js';
import { STATIC_PATHS } from '../lib/seo.js';
import { TOOLS } from '../public/assets/tools.js';

const html = renderWhy();

test('/why-openorbia/ gives the tagline, the tool count from the Launch List and seven questions, each linking to its proof', () => {
  assert.ok(html.includes(TAGLINE));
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

test('the examples are real listings, each with its free plan, its catch, its check date and its own pricing page as the source', async () => {
  const { examples, EXAMPLE_SLUGS, changeCount } = await import('../lib/why-openorbia.js');
  const ex = examples();
  assert.equal(ex.length, EXAMPLE_SLUGS.length, 'every example tool is still listed with a catch, a date and a source');
  for (const t of ex) {
    assert.ok(html.includes(`href="/tool/${t.slug}/"`), t.slug);
    assert.ok(html.includes(`href="${t.facts.sources[0]}"`), `${t.slug}: links its source`);
  }
  assert.ok(changeCount() > 0 && html.includes(`<b>${changeCount()}</b>`));
});

test('the page has its own share card', async () => {
  const { existsSync } = await import('node:fs');
  assert.ok(html.includes('<meta property="og:image" content="https://www.openorbia.com/og/why-openorbia.png">'));
  assert.ok(existsSync(new URL('../public/og/why-openorbia.png', import.meta.url)));
});
