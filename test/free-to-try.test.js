// /free-to-try/ (lib/free-to-try.js): tools whose free part runs out, kept apart from the free Launch List and Launch Week
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRIALS, NOT_CONFIRMED, FREE_TO_TRY_PATHS, freeToTryResponse, renderFreeToTry } from '../lib/free-to-try.js';
import { TOOLS } from '../public/assets/tools.js';
import { sitemapXml } from '../lib/seo.js';
import { canonicalRedirect } from '../lib/security-headers.js';

test('every Free to try row is sourced on the tool’s own https page, says how the free part runs out, and never guesses the card', () => {
  for (const t of TRIALS) {
    assert.match(t.url, /^https:\/\//, t.name);
    assert.match(t.source, /^https:\/\//, t.name);
    assert.ok(['biz', 'job', 'sec'].includes(t.category), t.name);
    assert.ok(t.trial && t.trial.length <= 60, t.name);
    assert.ok(t.what && t.catch && t.catch.length <= 90, t.name);
    assert.ok([null, 'yes', 'no'].includes(t.card), t.name);
    assert.match(t.checked, /^\d{4}-\d{2}-\d{2}$/, t.name);
  }
});

test('a Free to try tool is never also on the free Launch List', () => {
  const free = new Set(TOOLS.map(t => t.name.toLowerCase()));
  for (const t of TRIALS) assert.ok(!free.has(t.name.toLowerCase()), t.name);
});

test('the page: 200, canonical, explains the rule and links back to the free lists; noindex and out of the sitemap while empty', async () => {
  const res = freeToTryResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/free-to-try/">'));
  assert.ok(html.includes('href="/tools/"') && html.includes('href="/launches/"'));
  assert.ok(html.includes('not in the weekly launches or the voting'));
  assert.match(html, /<title>[^<]{20,70}<\/title>/);
  const inSitemap = sitemapXml().includes('<loc>https://www.openorbia.com/free-to-try/</loc>');
  if (TRIALS.length) {
    assert.ok(!html.includes('name="robots" content="noindex"'));
    assert.ok(inSitemap);
    for (const t of TRIALS) assert.ok(html.includes(`href="${t.source}"`), t.name);
  } else {
    assert.ok(html.includes('<meta name="robots" content="noindex">'));
    assert.ok(!inSitemap);
    assert.deepEqual(FREE_TO_TRY_PATHS, []);
  }
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/free-to-try')).headers.get('location'), '/free-to-try/');
});

test('a listed tool shows its trial on the card, and says Not confirmed where the source is silent', () => {
  TRIALS.push({ name: 'Example Trial Tool', url: 'https://example.com/', source: 'https://example.com/pricing', category: 'biz',
    what: 'Makes example images.', trial: '5 images, once', after: null, card: null, catch: 'Credits do not renew', checked: '2026-11-28' });
  try {
    const html = renderFreeToTry();
    assert.ok(html.includes('Trial: 5 images, once'));
    assert.ok(html.includes(`${NOT_CONFIRMED} on the official page`));
    assert.ok(html.includes('href="https://example.com/pricing"'));
    assert.ok(!html.includes('name="robots" content="noindex"'));
  } finally {
    TRIALS.pop();
  }
});
