// The "You're in orbit" screen after a tool is submitted: lib/forms.js submitReceipt gives it only what the maker just sent and
// their week's dates; public/assets/forms.js draws it with textContent only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { submitReceipt } from '../lib/forms.js';
import { weekSlots } from '../lib/slots.js';

const now = Date.parse('2026-12-25T16:00:00Z');
const v = { tool_name: 'Quipx', description: 'Turn meeting notes into tasks', email: 'maker@example.com', badge_url: '', maker_name: 'Private Name' };

test('a picked week: its number, range, slots left after this one, launch day and asset deadline', () => {
  const slots = weekSlots({ now });
  const wk = slots.find(s => !s.full);
  const r = submitReceipt({ v, saved: { week: wk.date, token: 't' }, now, slots });
  assert.equal(r.tool, 'Quipx'); assert.equal(r.line, 'Turn meeting notes into tasks'); assert.equal(r.email, 'maker@example.com');
  assert.equal(r.week.n, wk.week); assert.equal(r.week.range, wk.label); assert.equal(r.week.left, wk.left); assert.equal(r.week.total, 25);
  assert.match(r.week.opens, /^Monday, [A-Z][a-z]{2} \d{1,2}$/);
  assert.match(r.week.assets, /^[A-Z][a-z]+day, [A-Z][a-z]{2} \d{1,2}$/);
  assert.equal(r.next, null); assert.equal(r.status, true); assert.equal(r.badge, false);
  assert.ok(!JSON.stringify(r).includes('Private Name'), 'nothing beyond what the screen shows');
});

test('no week picked (or before the migration): no week, the next open week instead, no status page', () => {
  const r = submitReceipt({ v: { ...v, badge_url: 'https://example.com' }, saved: {}, now });
  assert.equal(r.week, null); assert.equal(r.status, false); assert.equal(r.badge, true);
  assert.ok(r.next === null || (Number.isInteger(r.next.n) && /^Monday/.test(r.next.opens)));
});

test('the screen is drawn with textContent, links only our own status page, and stands still with reduced motion', () => {
  const js = readFileSync(new URL('../public/assets/forms.js', import.meta.url), 'utf8');
  const part = js.slice(js.indexOf('const orbitScreen'), js.indexOf("form.addEventListener('submit'"));
  assert.ok(part.length > 500 && !part.includes('innerHTML'));
  assert.ok(js.includes("out.status_url.startsWith('https://www.openorbia.com/submit/status/?t=')"));
  const css = readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8');
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.ok-tick path{animation:none;stroke-dashoffset:0}.ok-tool .st::before,.ok-week::after{animation:none}'));
  // the header is the "Stuck?" card (planet, tilted ring, gold moon), and its tilt only follows the pointer with motion on and a mouse
  // the lightning power-up is drawn only with motion on, and cleans itself up
  assert.ok(/if \(!still\) \{\s*const bolts = svgEl\('svg', \{ class: 'ok-bolts'/.test(part));
  assert.ok(part.includes("hero.classList.remove('ok-charge'); bolts.remove();"));
  assert.ok(part.includes("el('div', 'stuck ok-hero')") && part.includes("'stuck-planet', 'stuck-ring', 'stuck-moon'"));
  assert.ok(/if \(!still && window\.matchMedia && window\.matchMedia\('\(hover: hover\)'\)\.matches\)/.test(part));
});
