// Platform positioning (2026-11-19): OpenOrbia covers four main categories equally (Productivity, Automation & AI, Careers, Security);
// Small businesses, Job seekers and Security teams stay as audience filters, never the whole scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToolsPage } from '../lib/tools-page.js';
import { MENUS, HEADER_CSS } from '../lib/header.js';
import { MAIN_CATEGORIES, homeCategoriesHtml } from '../lib/categories.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const home = file('public/index.html'), list = renderToolsPage();
const THREE_AUDIENCES_AS_SCOPE = /for small businesses, job seekers and security teams/i;

test('the homepage head, hero and /tools/ describe all four categories, not three audiences', () => {
  for (const [name, html] of [['homepage', home], ['/tools/', list]]) {
    const head = html.slice(0, html.indexOf('</head>'));
    assert.doesNotMatch(head, THREE_AUDIENCES_AS_SCOPE, `${name} head`);
    for (const word of ['productivity', 'automation', 'careers', 'security']) assert.match(head.toLowerCase(), new RegExp(word), `${name} head: ${word}`);
  }
  const hero = home.slice(home.indexOf('<section class="hero">'), home.indexOf('</section>', home.indexOf('<section class="hero">')));
  assert.match(hero, /productivity, automation, careers and security/);
  assert.match(hero, /what needs a paid API/, 'the hero does not claim every tool is free to run');
});

test('the homepage shows the four categories first, each linking to its page and its topics, and keeps the three audience cards after them', () => {
  const cats = home.slice(home.indexOf('<section class="cats"'), home.indexOf('</section>', home.indexOf('<section class="cats"')));
  assert.ok(cats.includes('Explore AI tools by category'));
  assert.ok(cats.includes(homeCategoriesHtml()), 'the cards are what build:home writes (npm run build:home)');
  for (const c of MAIN_CATEGORIES) assert.ok(cats.includes(`<a class="cat-link" href="/category/${c.slug}/">`), c.slug);
  assert.equal((cats.match(/<ul class="cat-subs"/g) || []).length, 4);
  for (const c of ['biz', 'job', 'sec']) assert.ok(cats.indexOf(`href="/tools/?for=${c}&amp;free=1"`) > cats.indexOf('/category/security/'), `${c}: audiences come second`);
});

test('the Tools menu offers search, the four categories and the guides, and still fits a phone (full width under 820px)', () => {
  const heads = [...MENUS.tools.matchAll(/<p class="mm-h">([^<]+)<\/p>/g)].map(m => m[1]);
  assert.deepEqual(heads, ['Categories', 'Guides']);
  for (const c of MAIN_CATEGORIES) assert.ok(MENUS.tools.includes(`href="/category/${c.slug}/"`), c.slug);
  for (const h of ['/tools/', '/compare/', '/free-ai-apis/', '/will-it-run/', '/request/']) assert.ok(MENUS.tools.includes(`href="${h}"`), `${h} kept`);
  assert.match(HEADER_CSS, /@media \(max-width:820px\)\{\.mm\{position:static\}\.mm-panel\{left:0;right:0;width:auto;top:100%\}\}/);
});

test('/tools/ links to the four category pages and keeps its audience chips', () => {
  for (const c of MAIN_CATEGORIES) assert.ok(list.includes(`href="/category/${c.slug}/"`), c.slug);
  for (const c of ['biz', 'job', 'sec']) assert.ok(list.includes(`<a class="tp-chip" href="/tools/?for=${c}">`), c);
});
