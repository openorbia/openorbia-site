import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// public/assets/forms.js: "Could not reach the server" only when the request itself fails, never when the server said yes and the
// thank-you screen failed to draw (a maker saw it on 2026-12-28 and gave up on the form).
test('forms: the network error message is only for a failed request', () => {
  const src = readFileSync(new URL('../public/assets/forms.js', import.meta.url), 'utf8');
  const fetchAt = src.indexOf("res = await fetch(form.action");  // the first send
  const netCatch = src.indexOf('} catch {', fetchAt);
  const okAt = src.indexOf('if (res.ok && out.ok) {', fetchAt);
  assert.ok(fetchAt > 0 && netCatch > fetchAt && okAt > netCatch, 'the request has its own try, closed before the success branch');
  const msg = "say('Could not reach the server. Check your connection and try again.', false)";
  assert.equal(src.split(msg).length - 1, 1, 'the message appears once');
  assert.ok(src.indexOf(msg) > netCatch && src.indexOf(msg) < okAt, 'and only in the request catch');
});

// The spam check: a Turnstile token is good for 300 seconds and works once. Makers who took longer than that on /submit/ were told the
// check failed (2026-12-30 and 31), so an old token is swapped before sending, and a turnstile_failed answer gets one fresh token and one retry.
test('forms: a stale or refused spam-check token is replaced, and the send retried once', () => {
  const src = readFileSync(new URL('../public/assets/forms.js', import.meta.url), 'utf8');
  const ts = readFileSync(new URL('../public/assets/turnstile.js', import.meta.url), 'utf8');
  assert.match(ts, /options\.callback = \(\) => \{ el\.dataset\.tokenAt = String\(Date\.now\(\)\); \}/, 'turnstile.js records when each token was made');
  assert.match(src, /tokenAge\(\) > 270000/, 'a token older than 270 s is replaced before sending');
  assert.match(src, /out\.code === 'turnstile_failed'/, 'a refused token gets a retry');
  assert.equal(src.split("res = await fetch(form.action").length - 1, 2, 'one first send and at most one retry');
  assert.match(src, /return done\(v === old \? '' : v\)/, 'the retry never reuses the refused token');
});
