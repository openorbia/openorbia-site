// The Next launch pill in the header (beside Submit a tool), the "Make your tool easier to find on" row, and the promo bar's code shown as plain text
// (no boxed square), modeled on the founder's reference on 2026-11-30.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { HEADER_CSS as HEADER_CSS_TEXT } from '../lib/header.js';
const HEADER_CSS = HEADER_CSS_TEXT.split('\n');

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = file('public/index.html');
const script = file('public/assets/local-time.js');
const hero = home.slice(home.indexOf('<section class="hero">'), home.indexOf('</section>', home.indexOf('<section class="hero">')));

test('the Next launch pill sits right after "Submit a tool" in the shared header, gold, hidden until it has a time', async () => {
  const { headerHtml } = await import('../lib/header.js');
  const nav = headerHtml('');
  assert.ok(nav.includes('<a class="btn ghost" href="/submit/">Submit a tool</a>\n  <a class="nl-pill" id="nl-pill" href="/launches/"'), 'right next to Submit a tool, not under it');
  assert.match(nav, /<a class="nl-pill" id="nl-pill"[^>]* hidden>/);
  assert.ok(nav.includes('<span class="nl-pill-t" id="nl-pill-t">Every Monday</span>'), 'no --:--:-- placeholder for crawlers or visitors without JavaScript');
  assert.ok(HEADER_CSS.some(r => r.startsWith('.nl-pill{') && r.includes('border:1px solid rgba(255,216,77,.6)')), 'a gold border, like the orbiting sale badge');
  assert.ok(HEADER_CSS.includes('@media (max-width:1039px){.nl-pill{display:none}}'), 'under 1040px the header would wrap: the floating orbit clock shows instead');
  assert.ok(home.includes(nav.match(/<a class="nl-pill"[^>]*>/)[0]), 'the homepage header has it (npm run build:home)');
  assert.ok(!home.includes('nl-card'), 'the hero card is gone');
});

test('nav.js counts the pill down to the next Monday opening from the launch-clock meta, never naming a zone', () => {
  const nav = file('public/assets/nav.js');
  const block = nav.slice(nav.indexOf("getElementById('nl-pill')"));
  assert.ok(block.includes('meta[name="openorbia-launch-zone"]') && block.includes("p.weekday === 'Mon' && Number(p.hour) === 0"));
  assert.ok(block.includes('opens - Date.now()') && block.includes('pill.hidden = false'));
  assert.ok(!/timeZone:\s*['"]/.test(block), 'the zone comes from the meta tag');
});

test('the hero clips the planet rings at the screen edge, so the page never scrolls sideways', () => {
  assert.ok(home.includes('.hero{overflow-x:clip;overflow-clip-margin:16px}'));
  // the hero's sideways clip cut the orbit rings at the page column's edge on wide screens (Chrome ignores calc() in overflow-clip-margin,
  // and the margin does nothing with one clipped axis), so from 1200px the hero no longer clips and the sky fills the whole window
  assert.ok(!home.includes('overflow-clip-margin:calc('));
  assert.ok(home.includes('.hero{overflow-x:clip;overflow-clip-margin:16px}'), 'narrow screens keep the clip');
  const wide = home.split(String.fromCharCode(10)).find(l => l.startsWith('@media (width>=1200px){body{overflow-x:clip}.hero{overflow:visible}'));
  assert.ok(wide, 'the wide-screen rules');
  assert.ok(wide.includes('.hero-sky,.hero-pad{left:50%;right:auto;width:100vw;margin-left:-50vw}') && wide.includes('.hero-sky b{right:calc(50vw - 520px)}') && wide.includes('.hero-pad .floor{right:calc(50vw - 520px)}'));
});

test('the floating orbit clock steps aside while the header pill is on screen', () => {
  assert.ok(script.includes("document.getElementById('nl-pill')"));
  assert.ok(script.includes('orbit.hidden=hidden||!live||cardInView'));
  assert.ok(script.includes('new IntersectionObserver'));
});

test('"Make your tool easier to find on" shows six self-hosted marks, named for screen readers, with no claim of partnership', () => {
  const row = hero.match(/<a class="find-on" href="#makers">[\s\S]*?<\/a>/)?.[0];
  assert.ok(row, 'the row is in the hero and links to the makers section, which explains how and says we do not control results');
  assert.ok(row.includes('Make your tool easier to find on'));
  const names = ['google', 'gemini', 'claude', 'chatgpt', 'perplexity', 'grok'];
  assert.deepEqual([...row.matchAll(/<img src="([^"]+)"/g)].map(m => m[1]), names.map(n => `/assets/find-on/${n}.svg`));
  for (const n of names) {
    const svg = file(`public/assets/find-on/${n}.svg`);
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), n);
    assert.ok(!/<script|href=|xlink|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(svg), `${n}: no scripts or outside references`);
  }
  assert.ok(row.includes('aria-label="Google, Gemini, Claude, ChatGPT, Perplexity and Grok"'));
  assert.ok(!/partner|official|endorse|featured|as seen/i.test(row));
  assert.ok(home.includes("We don't control their results."), 'the honest line in the makers section stays');
  assert.ok(existsSync(new URL('../public/assets/find-on/google.svg', import.meta.url)));
});

// changed 2026-11-30 (founder): the sale code sits in a dashed box in the full-width sale bar, like the reference he gave
test('the promo code is a button in a dashed box, with its copy icon', async () => {
  const css = HEADER_CSS.find(r => r.startsWith('.promo-code{'));
  assert.match(css, /border:1\.5px dashed/);
  for (const p of ['public/index.html', 'public/launch-list/index.html', 'public/assets/launch.css']) assert.ok(file(p).includes(css), p);
  const { saleBarHtml } = await import('../lib/promo.js');   // the sale bar is off on the pages (2026-12-01) but its markup and styles are kept
  assert.match(saleBarHtml(), /<button type="button" class="promo-code" id="promo-copy" aria-label="Copy the code [A-Z0-9]+">/);
});

test('the makers headline types search and AI assistant names, while screen readers and crawlers get the plain words', () => {
  const h2 = home.match(/<h2 id="mk-h"[^>]*>[\s\S]*?<\/h2>/)[0];
  assert.ok(!h2.includes('aria-label'), 'no label in the page: text extractors read the words once');
  assert.equal(h2.split('search engines and AI assistants').length - 1, 1, 'the plain words appear exactly once');
  const names = h2.match(/data-names="([^"]+)"/)[1].split(',');
  const pills = [...home.matchAll(/<li style="--i:\d">([^<]+)<\/li>/g)].map(m => m[1]);
  assert.deepEqual(names, pills, 'the same names as "Your launch page is made to be found on"');
  assert.match(h2, /<span class="mk-type" id="mk-type"[^>]*>search engines and AI assistants<\/span>/, 'without JavaScript the words stay');
  const js = file('public/assets/home.js');
  assert.ok(js.includes("h2.setAttribute('aria-label'"), 'home.js labels the heading with the plain sentence once the typing starts');
  assert.ok(js.includes("getElementById('mk-type')") && js.includes("matchMedia('(prefers-reduced-motion:no-preference)')"), 'home.js types them, never for reduced motion');
});

test('the Next launch countdown stays in the header row, beside Submit a tool (at the right end of the full-width header), and is never pinned over the top banner', () => {
  const rule = '.nl-pill{position:fixed';
  assert.ok(!HEADER_CSS_TEXT.includes(rule), 'lib/header.js');
  for (const f of ['public/assets/launch.css', 'public/index.html', 'public/launch-list/index.html']) assert.ok(!readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes(rule), f);
});

test("on wide screens the Next launch time is plain text inside the Next week's launches block, above this week's launches (the header box and the floating clock step aside); narrow screens keep the header pill", () => {
  const rail = home.slice(home.indexOf('<aside class="rail"'), home.indexOf('</aside>'));
  assert.ok(rail.indexOf('id="nextwk"') < rail.indexOf('data-nl-line') && rail.indexOf('data-nl-line') < rail.indexOf('id="week"'), "the Next launch line is in the next-week block, above this week's launches");
  assert.ok(rail.includes('data-nl-time') && /Next launch/.test(rail));
  assert.ok(home.includes('.rail-next[hidden]{display:none}'), 'hidden until there is a time to show');
  assert.ok(!/\.rail \.week,#nl-pill|\.rail \.week,\.orbit-clock/.test(home), "this week's launches are not hidden by the pill rule");
  assert.ok(home.includes('#nl-pill,.orbit-clock{display:none}'), 'wide screens: no header box, no floating clock');
  assert.ok(home.includes('.rail-next{display:flex;') && home.includes('@media (width>=1040px) and (width<1240px){.rail-next{display:none}}') && home.includes('@media (max-width:560px){.orbit-clock{display:none}}'), 'phones: the line shows inline and the floating clock steps aside; the header pill zone hides the duplicate');
  const nav = file('public/assets/nav.js');
  assert.ok(nav.includes("querySelectorAll('[data-nl-time]')") && nav.includes("querySelectorAll('[data-nl-line]')"), 'nav.js ticks it with the pill and hides it once the week opens');
  assert.ok(/\.rail \.countdown div\{text-align:center\}/.test(home) && /\.rail \.week-note\{text-align:center\}/.test(home), "the countdown and its note are centred in this week's block");
});
