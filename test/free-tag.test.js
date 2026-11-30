// The green "Free" tag on cards (freeTag in public/assets/facts.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freeTag, needsPaidService, accessLabel, accessLevel } from '../public/assets/facts.js';
import { ROWS } from '../public/assets/tools.js';
import { card } from '../public/assets/launch-list.js';

test('each tool gets the tag for its access level, from its own facts: Free, Free with optional paid parts, or Needs paid service', () => {
  assert.equal(freeTag({ paidDeps: { level: 'required' } }), '');
  assert.ok(freeTag({ paidDeps: { level: 'optional' } }).includes('class="tg opt">Free, optional paid parts<'));
  assert.ok(freeTag({ paidDeps: { level: 'none' } }).includes('>Free<'));
  assert.ok(freeTag(undefined).includes('>Free<'), 'a listing with no paidDeps keeps the plain Free tag');
  assert.equal(accessLabel(undefined), '', 'nothing is assumed when there is no paidDeps');
  assert.equal(accessLabel({ paidDeps: { level: 'weird' } }), '');
  for (const row of ROWS) {
    const html = card(row), facts = row[8];
    const level = accessLevel(facts);
    assert.equal(html.includes('class="tg free"'), level !== 'paid' && level !== 'optional', row[0]);
    assert.equal(html.includes('class="tg opt"'), level === 'optional', row[0]);
    assert.ok(!(html.includes('class="tg free"') && html.includes('class="tg paid"')), row[0]);
  }
});

test('the access level counts match the facts: 2 need a paid service, the rest are free or free with optional paid parts', () => {
  const by = l => ROWS.filter(r => accessLevel(r[8]) === l).length;
  assert.equal(by('paid'), ROWS.filter(r => needsPaidService(r[8])).length);
  assert.equal(by('free') + by('optional') + by('paid'), ROWS.length);
});

test('the static Launch List carries the Free tag and its style', () => {
  const html = readFileSync(new URL('../public/launch-list/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('.tg.free{') && html.includes('class="tg free"') && html.includes('.tg.opt{') && html.includes('class="tg opt"'));
  assert.ok(readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8').includes('.tg.free{'));
});
