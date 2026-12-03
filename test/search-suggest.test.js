// Instant answers under the search boxes (public/assets/search-suggest.js, loaded by nav.js on first focus)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const js = file('public/assets/search-suggest.js');
const nav = file('public/assets/nav.js');

test('nav.js loads the suggestions only when a search box is first focused, as a stamped dynamic import', () => {
  assert.match(nav, /querySelectorAll\('\.nsearch input\[name="q"\], \.hs input\[name="q"\]'\)/);
  assert.match(nav, /addEventListener\('focus', \(\) => \{ import\('\.\/search-suggest\.js\?v=[0-9a-f]{10}'\)/);
  assert.ok(nav.includes('{ once: true }'));
  assert.ok(!/^import /m.test(nav), 'nav.js stays a plain script: it never fetches the tool list on its own');
});

test('the suggestions use the /request/ matcher on the checked facts, show three, and never send what is typed anywhere', () => {
  assert.ok(js.includes("from './free-setup.js?v=") && js.includes("from './facts.js?v="));
  assert.ok(js.includes('suggest(q)'));
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|navigator\./.test(js), 'nothing typed leaves the browser');
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(js), 'text goes in as text only');
  assert.ok(js.includes('MIN = 3') && js.includes('setTimeout(render, 120)'));
  assert.ok(js.includes("'See every match'") && js.includes('/tools/?${new URLSearchParams({ q })}'), 'Enter and the link still go to the full search');
});

test('the box can be closed (Escape, click away, focus leaving) and is announced politely', () => {
  assert.ok(js.includes("e.key === 'Escape'") && js.includes("'focusout'") && js.includes("document.addEventListener('click'"));
  assert.ok(js.includes("setAttribute('aria-live', 'polite')") && js.includes("'aria-label', 'Top matches'"));
});

test('both search boxes exist for it to attach to, and the stamp script follows dynamic imports', () => {
  assert.ok(file('lib/header.js').includes('class="nsearch"') && file('lib/header.js').includes('name="q"'));
  assert.ok(file('public/index.html').includes('<form class="hs" action="/tools/" method="get" role="search">'));
  assert.match(file('scripts/stamp-assets.mjs'), /IMPORT_RE = \/\(\(\?:from\\s\*\|import\\\(\)/, 'a version change in search-suggest.js changes nav.js too');
});
