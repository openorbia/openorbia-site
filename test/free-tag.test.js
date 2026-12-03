// The green "Free" tag on cards (freeTag in public/assets/facts.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freeTag, needsPaidService, accessLabel, accessLevel , pricingStatus } from '../public/assets/facts.js';
import { ROWS, slugOf } from '../public/assets/tools.js';
import { renderToolsPage } from '../lib/tools-page.js';

const page = renderToolsPage();
const card = row => page.split(`<h2><a href="/tool/${slugOf(row[0])}/">`)[1].split('</li>')[0];   // a /tools/ card (the Launch List card until 2026-12-02)

test('each tool gets the tag for its access level, from its own facts: Free, Free with optional paid parts, or Needs paid service', () => {
  assert.equal(freeTag({ paidDeps: { level: 'required' } }), '');
  assert.ok(freeTag({ paidDeps: { level: 'optional' } }).includes('class="tg opt">Free, optional paid features<'));
  assert.ok(freeTag({ paidDeps: { level: 'none' } }).includes('>Free<'));
  assert.ok(freeTag(undefined).includes('>Free<'), 'a listing with no paidDeps keeps the plain Free tag');
  assert.equal(accessLabel(undefined), '', 'nothing is assumed when there is no paidDeps');
  assert.equal(accessLabel({ paidDeps: { level: 'weird' } }), '');
  for (const row of ROWS) {
    const html = card(row), facts = row[8];
    const level = accessLevel(facts);
    // changed 2026-12-02: the card's tag is the one pricing status (pricingStatus: accessType and paidDeps together)
    const status = pricingStatus(facts);
    assert.equal(html.includes('class="tg free"'), status === 'free', row[0]);
    assert.equal(html.includes('class="tg opt"'), status === 'optional', row[0]);
    assert.ok(!(html.includes('class="tg free"') && html.includes('class="tg paid"')), row[0]);
  }
});

test('the access level counts match the facts: 2 need a paid service, the rest are free or free with optional paid parts', () => {
  const by = l => ROWS.filter(r => accessLevel(r[8]) === l).length;
  assert.equal(by('paid'), ROWS.filter(r => needsPaidService(r[8])).length);
  assert.equal(by('free') + by('optional') + by('paid'), ROWS.length);
});

test('/tools/ carries the Free tags, styled by the shared stylesheet', () => {
  assert.ok(page.includes('class="tg free"') && page.includes('class="tg opt"'));
  assert.ok(readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8').includes('.tg.opt{'));
  assert.ok(readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8').includes('.tg.free{'));
});
