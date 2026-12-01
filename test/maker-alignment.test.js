// The maker-facing pages say the same things: the four listing rules, no paid placement, and no sale banner on /submit/ or /makers/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderSubmit } from '../lib/form-pages.js';
import { renderMakers } from '../lib/makers.js';
import { renderHowWeCheck } from '../lib/how-we-check.js';

const text = h => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const pages = { '/submit/': text(renderSubmit({ siteKey: 'x' })), '/makers/': text(renderMakers(Date.parse('2026-12-01T18:00:00Z'))), '/how-we-check/': text(renderHowWeCheck()) };

test('/submit/ and /makers/ state the same listing rules', () => {
  for (const p of ['/submit/', '/makers/']) {
    assert.match(pages[p], /open[- ]source license|open license/i, p);
    assert.match(pages[p], /no (trials?|trial and no card)|No trials/i, p);
    assert.match(pages[p], /6 months/i, p);
    assert.match(pages[p], /AI (is a core|as a core)|use AI as a core/i, p);
  }
});

test('no sale or discount banner on the maker pages; the paid directory service is stated as optional and separate', () => {
  for (const p of ['/submit/', '/makers/']) {
    assert.ok(!/50%|% off|discount|promo code|SAVE\d+/i.test(pages[p]), `${p}: no discount wording`);
  }
  assert.match(pages['/submit/'], /optional/i);
  assert.match(pages['/submit/'], /does not affect your listing/i);
  assert.match(pages['/makers/'], /No paid queue-skipping|no paid placement/i);
});
