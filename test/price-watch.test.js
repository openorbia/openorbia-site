// AI Tool Price Watch (lib/price-watch.js): cost changes in plain words, built only from the Free AI Index history
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describe, priceEvents, renderPriceWatch, PRICE_WATCH_PATH } from '../lib/price-watch.js';
import { sitemapXml } from '../lib/seo.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

test('plain-language headlines, and no guess about better or worse for a changed free plan', () => {
  assert.equal(describe('cardRequired', 'no', 'yes').headline, 'Now needs a card');
  assert.equal(describe('cardRequired', 'yes', 'no').headline, 'No longer needs a card');
  assert.equal(describe('paidDeps', 'none', 'required').headline, 'Now needs a paid service to work');
  assert.equal(describe('paidDeps', 'required', 'optional').headline, 'No longer needs a paid service');
  assert.equal(describe('freeTier', 'a', 'b').headline, 'Free plan changed');
  assert.equal(describe('catch', 'a', 'b').kind, 'other');
});

test('every event comes from the history, newest first, never the first version', () => {
  const ev = priceEvents();
  const fieldCount = HISTORY.entries.slice(1).reduce((n, e) => n + e.changed.reduce((m, c) => m + c.fields.length, 0) + e.removed.length, 0);
  assert.equal(ev.length, fieldCount);
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i - 1].date >= ev[i].date);
  assert.ok(!ev.some(e => e.date === HISTORY.entries[0].date && e.headline === 'Added'));
});

test('the page: old and new wording shown, feed linked, method stated, in the sitemap', () => {
  const html = renderPriceWatch();
  const money = priceEvents().filter(e => e.kind === 'money' && e.field);
  if (money.length) assert.ok(html.includes('From “'));
  assert.ok(html.includes('href="/feeds/changes.xml"'));
  assert.ok(html.includes("we don't call it better or worse"));
  assert.ok(html.includes(`<link rel="canonical" href="https://www.openorbia.com${PRICE_WATCH_PATH}">`));
  assert.ok(sitemapXml().includes(`<loc>https://www.openorbia.com${PRICE_WATCH_PATH}</loc>`));
});
