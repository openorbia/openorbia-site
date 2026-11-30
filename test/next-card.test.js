// The homepage's next-launch card (#next-card, public/assets/local-time.js): big digits to the next Monday 12:00 AM on the
// launch clock, ticking every second, with this week's launch count from /api/launches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = file('public/index.html');

function run(now, api = null) {
  const el = () => ({ hidden: true, textContent: '', append(...xs) { this.textContent += xs.map(x => (typeof x === 'string' ? x : x.textContent)).join(''); } });
  const units = { d: el(), h: el(), m: el(), s: el() };
  const dWrap = el();
  const card = { hidden: true, querySelector: s => (s === '.next-d' ? dWrap : units[/data-u="(\w)"/.exec(s)[1]]) };
  const count = el();
  const ids = { 'next-card': card, 'next-count': count, 'next-launch': el() };
  const metas = { 'meta[name="openorbia-launch-zone"]': { content: 'America/Chicago' }, 'meta[name="openorbia-launch-time"]': { content: '12:00 AM Central' } };
  const document = { getElementById: id => ids[id] || null, querySelector: s => metas[s] || null, createElement: () => el() };
  const timers = [];
  class FakeDate extends Date { static now() { return now; } }
  let fetched = null;
  const fetch = url => { fetched = url; return Promise.resolve({ ok: !!api, json: () => Promise.resolve(api) }); };
  vm.runInNewContext(file('public/assets/local-time.js'), { document, Intl, Date: FakeDate, Math, Number, Object, String, Promise, fetch, setInterval: (fn, ms) => { timers.push(ms); return 1; }, clearInterval() {} });
  return { card, units, dWrap, count, timers, fetched: () => fetched };
}

test('the card markup: hidden until the script runs, with the text countdown inside it and a link to the launches', () => {
  assert.ok(home.includes('<div class="next-card" id="next-card" hidden>'));
  const card = home.slice(home.indexOf('<div class="next-card"'), home.indexOf('</div>', home.indexOf('id="next-foot"')));
  assert.ok(card.includes('id="next-launch" role="timer"'), 'the plain-text countdown stays, for screen readers');
  assert.ok(card.includes('<a class="next-foot" href="/launches/"'));
  assert.ok(card.includes('<p class="next-digits" aria-hidden="true">'));
});

test('digits: hours, minutes and seconds to Monday 12:00 AM Central, ticking every second; days only when there are any', async () => {
  const sun = run(Date.parse('2026-11-30T02:12:15Z'));   // Sun 8:12:15 PM Central -> Mon Nov 30 06:00 UTC
  assert.equal(sun.card.hidden, false);
  assert.deepEqual(['h', 'm', 's'].map(k => sun.units[k].textContent), ['03', '47', '45']);
  assert.equal(sun.dWrap.hidden, true);
  assert.ok(sun.timers.includes(1000));
  const wed = run(Date.parse('2026-11-25T18:00:00Z'));
  assert.equal(wed.dWrap.hidden, false);
  assert.deepEqual(['d', 'h', 'm', 's'].map(k => wed.units[k].textContent), ['4', '12', '00', '00']);
});

test("this week's count comes from /api/launches, and the link text stays when the API has nothing", async () => {
  const r = run(Date.parse('2026-11-25T18:00:00Z'), { ok: true, week: 1, total: 26 });
  await new Promise(res => setTimeout(res, 0));
  assert.equal(r.fetched(), '/api/launches');
  assert.equal(r.count.textContent, '26 free tools in Launch Week 1');
  const none = run(Date.parse('2026-11-25T18:00:00Z'), null);
  await new Promise(res => setTimeout(res, 0));
  assert.equal(none.count.textContent, '');
});
