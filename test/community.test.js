// Community: GitHub Discussions on the site's repository, linked from the footer, every tool page, /contact/ and /privacy/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMMUNITY, COMMUNITY_OPEN, footerHtml } from '../lib/footer.js';
import { renderTool } from '../lib/tool-pages.js';
import { renderContact } from '../lib/contact.js';
import { renderPrivacy } from '../lib/privacy.js';
import { TOOLS } from '../public/assets/tools.js';

const D = 'https://github.com/openorbia/openorbia-site/discussions';

test('the Community links are exact: the repository, its Q&A category and its Show and tell category', () => {
  assert.deepEqual(COMMUNITY, { href: D, qa: D + '/categories/q-a', setups: D + '/categories/show-and-tell' });
});

// Since 2026-12-01 the repository is private, so the Discussions answer 404 to visitors: COMMUNITY_OPEN is false and no page links
// there. These tests check the switch both ways, so the links come back as they were once it is true.
test('Community is switched off while the repository is private', () => {
  assert.equal(COMMUNITY_OPEN, false);
});

test('while Community is off, no page links to the Discussions', () => {
  const pages = [footerHtml(2026), renderContact(), renderPrivacy(), ...TOOLS.map(t => renderTool(t))];
  for (const p of ['public/index.html', 'public/404.html']) pages.push(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
  for (const html of pages) assert.ok(!html.includes(D), 'a link to the private Discussions');
  assert.ok(!renderContact().includes('>Community</a>') && !renderPrivacy().includes('<b>Community.</b>'));
});

test('while Community is off, every tool page sends install questions to its "Stuck?" card, which opens /request/ for that tool', () => {
  for (const t of TOOLS) {
    const html = renderTool(t);
    assert.equal((html.match(/<aside class="stuck" aria-labelledby="stuck-h">/g) || []).length, 1, t.slug);
    assert.ok(html.includes(`href="/request/?tool=${t.slug}#form"`), t.slug);
    assert.ok(!html.includes('Community Q&amp;A'), t.slug);
  }
});

test('the footer keeps FAQ then Contact us in the Help column (Community sits between them once it is back)', () => {
  assert.ok(footerHtml(2026).includes('<li><a href="/faq/">FAQ</a></li><li><a href="/contact/">Contact us</a></li>'));
});

// CODE_OF_CONDUCT.md is the Contributor Covenant 2.1 as published at contributor-covenant.org/version/2/1/code_of_conduct/code_of_conduct.md,
// with only its contact placeholder filled in
test('CODE_OF_CONDUCT.md is the Contributor Covenant 2.1, with hello@openorbia.com as the contact and no placeholder left', async () => {
  const { readFileSync } = await import('node:fs');
  const coc = readFileSync(new URL('../CODE_OF_CONDUCT.md', import.meta.url), 'utf8');
  assert.ok(coc.includes('# Contributor Covenant Code of Conduct') && coc.includes('[Contributor Covenant][homepage], version 2.1'));
  assert.ok(coc.includes('responsible for enforcement at [hello@openorbia.com](mailto:hello@openorbia.com).'));
  assert.ok(!coc.includes('[INSERT'));
});
