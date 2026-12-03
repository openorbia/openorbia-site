// The homepage "Launch it free" bar to /submit/: a bare domain works, the lookup starts on arrival, and the confirmation names the real dates
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { submitMessage } from '../lib/forms.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the confirmation says what happens next with the real Launch Week dates, and still says the tool is not approved yet', () => {
  const msg = submitMessage(Date.parse('2026-12-03T18:00:00Z'));
  assert.match(msg, /It isn't approved yet: we check every tool against its official docs/);
  assert.match(msg, /launch assets reach us by Monday, Dec 7, it can launch in the Launch Week that starts Monday, Dec 14, 2026\.$/);
  assert.match(submitMessage(Date.parse('2026-12-10T18:00:00Z')), /by Monday, Dec 14, it can launch in the Launch Week that starts Monday, Dec 21, 2026\.$/, 'the dates move on with the clock');
  assert.doesNotMatch(msg, /approved and|will launch|guarantee/i, 'never a promise');
});

test('the bar takes a bare domain, and both scripts add https:// to it (and upgrade http://) before the lookup, which only reads over https', () => {
  assert.match(file('public/index.html'), /<input id="mkbar-url" name="url" type="text" inputmode="url" required/);
  for (const f of ['public/assets/forms.js', 'public/assets/submit-lookup.js']) {
    const js = file(f);
    assert.ok(js.includes('`https://${'), `${f}: bare domain gets https://`);
    assert.ok(js.includes("replace(/^http:\\/\\//i, 'https://')"), `${f}: http is upgraded`);
  }
  assert.ok(file('public/assets/submit-lookup.js').includes('if (url.value.trim()) run();'), 'a link that comes with the address is looked up on arrival');
});
