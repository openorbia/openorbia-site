import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// scripts/build-theme.mjs once turned rgb(var(--c)) into hsla(0,0%,NaN%,undefined), which browsers drop: the /launches/ podium lost
// its colors in the light theme (the founder's audit, 2026-12-29). No generated theme may carry NaN or undefined.
test('the generated light themes have no NaN or undefined values', () => {
  for (const f of ['theme-light.css', 'theme-light-home.css']) {
    const css = readFileSync(new URL(`../public/assets/${f}`, import.meta.url), 'utf8');
    assert.ok(!/NaN|undefined/.test(css), `${f} has a broken value: ${(css.match(/[^{};]*(NaN|undefined)[^;}]*/) || [''])[0]}`);
  }
});
