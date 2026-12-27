import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOOST_OFFERED, NEVER_FOR_SALE, MONEY_SUMMARY, BOOST_LINE } from '../lib/money.js';

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the money wording comes from one place on every page that states it', () => {
  assert.match(src('lib/about.js'), /\$\{esc\(MONEY_SUMMARY\)\}/);
  assert.match(src('lib/about.js'), /NEVER_FOR_SALE\.map/);
  assert.match(src('lib/about.js'), /\$\{esc\(BOOST_LINE\)\}/);
  assert.match(src('lib/how-we-check.js'), /\$\{esc\(BOOST_LINE\)\}/);
  assert.match(src('lib/faq.js'), /`Yes\. \$\{MONEY_SUMMARY\}`/);
  assert.match(src('lib/llms.js'), /- Cost: \$\{MONEY_SUMMARY\}/);
  for (const p of ['lib/about.js', 'lib/how-we-check.js', 'lib/faq.js', 'lib/llms.js'])
    assert.ok(!/Launchpad Boost is a 7-day|may optionally claim or purchase a 7-day/.test(src(p)), `${p}: no old Boost wording`);
});

test('while Boost is off, no page describes it as for sale; never-for-sale covers search and the API', () => {
  if (!BOOST_OFFERED) {
    assert.match(BOOST_LINE, /not offered right now/);
    assert.match(MONEY_SUMMARY, /Nothing on the site is promoted or sponsored/);
  }
  assert.ok(NEVER_FOR_SALE.some(x => /search results/.test(x) && /API/.test(x)));
});
