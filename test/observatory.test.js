// AI Transparency Observatory (lib/observatory.js): numbers from their owners, dated, and an honest "not tracked yet"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderObservatory, NOT_TRACKED, EXPLORE, OBS_PATH } from '../lib/observatory.js';
import { sitemapXml } from '../lib/seo.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

test('the numbers are the latest Free AI Index counts, with their date', () => {
  const html = renderObservatory(), last = HISTORY.entries.at(-1);
  assert.ok(html.includes(`list of ${last.date}`));
  assert.ok(html.includes(`<li><b>${last.counts.paidService.required}</b><span>need a paid service or key</span></li>`));
  assert.ok(html.includes(`${last.counts.paidService.none} need no paid service at all and ${last.counts.paidService.optional} offer one only as an option`));
});

test('says what is not tracked, links every part, and is in the sitemap', () => {
  const html = renderObservatory();
  for (const x of NOT_TRACKED) assert.ok(html.includes(x), x);
  for (const [href] of EXPLORE) assert.ok(html.includes(`href="${href}"`), href);
  assert.ok(sitemapXml().includes(`<loc>https://www.openorbia.com${OBS_PATH}</loc>`));
});
