// The header menus and the footer site map name the same pages, with the same words, in the same order (lib/nav-links.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MENUS } from '../lib/header.js';
import { footerHtml } from '../lib/footer.js';
import * as NAV from '../lib/nav-links.js';

const linksOf = html => [...html.matchAll(/<a(?: class="[^"]*")? href="([^"]+)">([^<]+)<\/a>/g)].map(m => [m[1].replace(/&amp;/g, '&'), m[2]]);
const footer = footerHtml(2026);
const footerLinks = linksOf(footer);
const sameLink = ([h1, l1]) => ([h2, l2]) => h1 === h2 && l1 === l2;

test('every link in a header menu is also in the footer, with the same words', () => {
  for (const [href, label] of linksOf(Object.values(MENUS).join(''))) {
    if (label.endsWith('→')) continue;   // the Tools menu's bottom links ("All tools →", "How we check tools →") repeat links listed elsewhere
    if (['/launch-list/', '/launches/', '/makers/'].includes(href) && /^(Tools|Launches|Makers)$/.test(label)) continue;   // the menu names
    if (href === '/request/' || href === '/submit/') continue;   // the menus' feature cards: Find my free setup and Submit a tool are in the footer under their own names
    assert.ok(footerLinks.some(sameLink([href, label])), `${label} (${href}) is in the footer`);
  }
});

test('every shared list appears in the same order in the header and the footer (open data: footer only)', () => {
  const header = Object.values(MENUS).join('');
  for (const [name, list] of Object.entries(NAV)) {
    const at = html => list.map(([href, label]) => html.indexOf(`href="${href}">${label}<`));
    // the open-data links are in the footer only (lib/nav-links.js, 2026-11-29)
    const places = name === 'DATA_LINKS' ? [['footer', footer]] : [['header', header], ['footer', footer]];
    for (const [where, html] of places) {
      const pos = at(html);
      assert.ok(pos.every(p => p >= 0), `${name}: all in the ${where}`);
      assert.deepEqual([...pos].sort((a, b) => a - b), pos, `${name}: same order in the ${where}`);
    }
  }
});

test('the four category headings in the footer link to the same category pages as the header', () => {
  for (const [href, label] of NAV.CATEGORY_PAGES) assert.ok(footer.includes(`<p class="sf-h"><a href="${href}">${label}</a></p>`), label);
});

test('Desktop app is a setup filter in both places', () => {
  assert.ok(NAV.SETUP_LINKS.some(([, l]) => l === 'Desktop app'));
  assert.ok(footer.includes('<a href="/launch-list/?setup=desktop">Desktop app</a>'));
});

test("the header's Launches menu is about launches only; the open-data links stay in the footer", () => {
  for (const [href] of NAV.DATA_LINKS) {
    assert.ok(!MENUS.launches.includes(`href="${href}"`), href);
    assert.ok(footer.includes(`href="${href}"`), href);
  }
});
