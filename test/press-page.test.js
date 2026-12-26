// /press/ (lib/press-page.js): findings match the research page, the founder statement waits for approval, citation rules are stated
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPress, FOUNDER_STATEMENT, BRAND_ASSETS, PRESS_PATH } from '../lib/press-page.js';
import { headlines, CHARTS } from '../lib/research.js';
import { sitemapXml } from '../lib/seo.js';
import { existsSync } from 'node:fs';

test('findings and charts come from the research module', () => {
  const html = renderPress();
  for (const h of headlines()) assert.ok(html.includes(h.text.replace(/'/g, '&#39;')) || html.includes(h.text), h.id);
  for (const id of Object.keys(CHARTS)) assert.ok(html.includes(`/research/chart/${id}.svg`), id);
});

test('no founder statement or bio until the founder approves it', () => {
  assert.equal(FOUNDER_STATEMENT.approved, false);
  assert.ok(!renderPress().includes('pr-founder-h'));
});

test('contact, citation rules, brand files that exist, and a sitemap entry', () => {
  const html = renderPress();
  assert.ok(html.includes('mailto:hello@openorbia.com'));
  assert.ok(html.includes('not "of all AI tools"') || html.includes('not &quot;of all AI tools&quot;'));
  assert.ok(html.includes('CC BY 4.0'));
  for (const a of BRAND_ASSETS) assert.ok(existsSync(new URL(`../public${a.file}`, import.meta.url)), a.file);
  assert.ok(sitemapXml().includes(`<loc>https://www.openorbia.com${PRESS_PATH}</loc>`));
});
