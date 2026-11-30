// The homepage hero's Next launch card, the "Make your tool easier to find on" row, and the promo bar's code shown as plain text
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

test('the hero has a Next launch card with h : m : s digits and a link to this week\'s launches', () => {
  const card = hero.match(/<aside class="nl-card" id="nl-card"[\s\S]*?<\/aside>/)?.[0];
  assert.ok(card, 'the card is inside the hero');
  assert.match(card, /Next launch<\/p>/);
  for (const u of ['d', 'h', 'm', 's']) assert.ok(card.includes(`data-u="${u}"`), u);
  assert.match(card, /<a class="nl-foot" href="\/launches\/">/);
  assert.ok(card.includes(' hidden>'), 'hidden until the script has a time to count down to');
  assert.match(home, /grid-template-areas:"badge nl" "h1 nl" "lede orb" "find orb" "acts orb" "proof orb"/, 'the card sits top right, under "Submit a tool"');
  assert.ok(/\.nl-card\{position:relative;[^}]*border:1px solid rgba\(255,216,77,\.6\)/.test(home),'a gold border, like the orbiting sale badge');
});

test('the card counts down to the launch clock from the page meta and takes its count from /api/launches, never a typed number', () => {
  const card = hero.match(/<aside class="nl-card"[\s\S]*?<\/aside>/)[0];
  assert.ok(!/\d+\s*(?:tools?|products?)\b/.test(card), 'no hard-coded count in the page');
  const block = script.slice(script.indexOf("getElementById('nl-card')"), script.indexOf('#orbit-clock: the countdown in'));
  assert.ok(block.includes('opens-Date.now()'), 'counts to `opens`, the next Monday opening on the launch clock (meta openorbia-launch-zone)');
  assert.ok(block.includes("fetch('/api/launches?limit=4')") && block.includes('String(j.total)'), 'the count is the API total');
  assert.ok(!/timeZone\s*:/.test(block), 'the card never names a zone');
  assert.ok(block.includes('/^\\/(?!\\/)/.test(l.logo_url)'), 'only same-site logo addresses (the CSP allows images from self only)');
});

test('the floating orbit clock steps aside while the hero card is on screen', () => {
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

test('the promo code is plain emphasized text with its copy action, not a boxed square', () => {
  const css = HEADER_CSS.find(r => r.startsWith('.promo-code{'));
  assert.match(css, /border:0/);
  assert.match(css, /background:none/);
  assert.ok(!/dashed/.test(HEADER_CSS.filter(r => r.startsWith('.promo-code')).join('')));
  for (const p of ['public/index.html', 'public/launch-list/index.html', 'public/assets/launch.css']) assert.ok(file(p).includes(css), p);
  assert.match(home, /<button type="button" class="promo-code" id="promo-copy" aria-label="Copy the code [A-Z0-9]+">/);
});

test('the makers headline types search and AI assistant names, while screen readers and crawlers get the plain words', () => {
  const h2 = home.match(/<h2 id="mk-h">[\s\S]*?<\/h2>/)[0];
  assert.ok(h2.includes('<span class="sr">search and AI assistants</span>'), 'the words a screen reader reads');
  const names = h2.match(/data-names="([^"]+)"/)[1].split(',');
  const pills = [...home.matchAll(/<li style="--i:\d">([^<]+)<\/li>/g)].map(m => m[1]);
  assert.deepEqual(names, pills, 'the same names as "Your launch page is made to be found on"');
  assert.match(h2, /<span class="mk-type" id="mk-type" aria-hidden="true"[^>]*>search and AI assistants<\/span>/, 'without JavaScript the words stay');
  const js = file('public/assets/home.js');
  assert.ok(js.includes("getElementById('mk-type')") && js.includes("matchMedia('(prefers-reduced-motion:no-preference)')"), 'home.js types them, never for reduced motion');
});
