import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// public/assets/forms.js: "Could not reach the server" only when the request itself fails, never when the server said yes and the
// thank-you screen failed to draw (a maker saw it on 2026-12-28 and gave up on the form).
test('forms: the network error message is only for a failed request', () => {
  const src = readFileSync(new URL('../public/assets/forms.js', import.meta.url), 'utf8');
  const fetchAt = src.indexOf("res = await fetch(form.action");
  const netCatch = src.indexOf('} catch {', fetchAt);
  const okAt = src.indexOf('if (res.ok && out.ok) {', fetchAt);
  assert.ok(fetchAt > 0 && netCatch > fetchAt && okAt > netCatch, 'the request has its own try, closed before the success branch');
  const msg = "say('Could not reach the server. Check your connection and try again.', false)";
  assert.equal(src.split(msg).length - 1, 1, 'the message appears once');
  assert.ok(src.indexOf(msg) > netCatch && src.indexOf(msg) < okAt, 'and only in the request catch');
});
