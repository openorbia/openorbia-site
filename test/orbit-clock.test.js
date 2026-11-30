// The homepage's floating orbit countdown (#orbit-clock, public/assets/local-time.js): the time to the next Monday 12:00 AM on the
// launch clock, ticking every second, at the bottom right on wide screens, with a button to hide it for the visit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = file('public/index.html');

function run(now, { hiddenBefore = false } = {}) {
  const el = () => ({ hidden: true, textContent: '', handlers: {}, addEventListener(t, fn) { this.handlers[t] = fn; } });
  const ids = { 'orbit-clock': el(), 'oc-time': el(), 'oc-x': el(), 'next-launch': el() };
  const metas = { 'meta[name="openorbia-launch-zone"]': { content: 'America/Chicago' }, 'meta[name="openorbia-launch-time"]': { content: '12:00 AM Central' } };
  const document = { getElementById: id => ids[id] || null, querySelector: s => metas[s] || null };
  const store = new Map(hiddenBefore ? [['openorbia-clock-hidden', '1']] : []);
  const sessionStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const timers = [];
  class FakeDate extends Date { static now() { return now; } }
  vm.runInNewContext(file('public/assets/local-time.js'), { document, sessionStorage, Intl, Date: FakeDate, Math, Number, Object, String, setInterval: (fn, ms) => { timers.push(ms); return 1; }, clearInterval() {} });
  return { clock: ids['orbit-clock'], time: ids['oc-time'], x: ids['oc-x'], timers, store };
}

test('the markup: hidden until the script runs, a link to the launches, a close button, wide screens only, the text countdown still in the week box', () => {
  assert.ok(home.includes('<div class="orbit-clock" id="orbit-clock" hidden>'));
  assert.ok(home.includes('<a class="oc-link" href="/launches/" aria-label="Next launch countdown: see this week\'s launches">'));
  assert.ok(home.includes('<button type="button" class="oc-x" id="oc-x" aria-label="Hide the countdown">×</button>'));
  // changed 2026-11-29 (founder): phones and smaller screens get a small clock at the bottom right instead of none
  assert.ok(home.includes('@media (max-width:1199px){.orbit-clock{top:auto;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom))}.oc-link{width:86px;height:86px;'), 'small, bottom right, on narrower screens');
  assert.ok(home.includes('.orbit-clock{position:fixed;right:max(24px,env(safe-area-inset-right));top:150px;'), 'top right, under the header');
  const week = home.slice(home.indexOf('<section class="week"'), home.indexOf('</section>', home.indexOf('<section class="week"')));
  assert.ok(week.includes('<p class="week-next" id="next-launch" role="timer" aria-live="off" hidden></p>'));
  assert.ok(!home.includes('id="next-card"'), 'one countdown, not two');
});

test('the time to Monday 12:00 AM Central, ticking every second; days only when there are any', () => {
  const sun = run(Date.parse('2026-11-30T02:12:15Z'));   // Sun 8:12:15 PM Central -> Mon Nov 30 06:00 UTC
  assert.equal(sun.clock.hidden, false);
  assert.equal(sun.time.textContent, '03:47:45');
  assert.ok(sun.timers.includes(1000));
  assert.equal(run(Date.parse('2026-11-25T18:00:00Z')).time.textContent, '4d 12:00:00');
});

test('closing it hides it for the rest of the visit; a hidden clock stays hidden', () => {
  const r = run(Date.parse('2026-11-25T18:00:00Z'));
  r.x.handlers.click();
  assert.equal(r.clock.hidden, true);
  assert.equal(r.store.get('openorbia-clock-hidden'), '1');
  assert.equal(run(Date.parse('2026-11-25T18:00:00Z'), { hiddenBefore: true }).clock.hidden, true);
});
