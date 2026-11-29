// The green "Free" tag on cards (freeTag in public/assets/facts.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freeTag, needsPaidService } from '../public/assets/facts.js';
import { ROWS } from '../public/assets/tools.js';
import { card } from '../public/assets/launch-list.js';

test('every tool gets the Free tag unless it needs a paid service, and never both labels', () => {
  assert.equal(freeTag({ paidDeps: { level: 'required' } }), '');
  assert.ok(freeTag({ paidDeps: { level: 'optional' } }).includes('>Free<'));
  assert.ok(freeTag(undefined).includes('>Free<'));
  for (const row of ROWS) {
    const html = card(row), facts = row[8];
    assert.equal(html.includes('class="tg free"'), !needsPaidService(facts), row[0]);
    assert.ok(!(html.includes('class="tg free"') && html.includes('class="tg paid"')), row[0]);
  }
});

test('the static Launch List carries the Free tag and its style', () => {
  const html = readFileSync(new URL('../public/launch-list/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('.tg.free{') && html.includes('class="tg free"'));
  assert.ok(readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8').includes('.tg.free{'));
});
