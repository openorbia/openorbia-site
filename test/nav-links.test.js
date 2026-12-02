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
    if (['/tools/', '/launches/', '/makers/', '/about/'].includes(href) && /^(Tools|Launches|For makers|About)$/.test(label)) continue;   // the menu names
    assert.ok(footerLinks.some(sameLink([href, label])), `${label} (${href}) is in the footer`);
  }
});

test('every shared list appears in the same order in the header and the footer', () => {
  const header = Object.values(MENUS).join('');
  const featured = [...header.matchAll(/<a class="mm-feat" href="([^"]+)"/g)].map(m => m[1]);   // a menu's feature card stands in for its link
  for (const [name, all] of Object.entries(NAV.SHARED_LISTS)) {
    for (const [where, html] of [['header', header], ['footer', footer]]) {
      const list = where === 'header' ? all.filter(([href]) => !featured.includes(href)) : all;
      const at = h => list.map(([href, label]) => h.indexOf(`href="${href}">${label}<`));
      const pos = at(html);
      assert.ok(pos.every(p => p >= 0), `${name}: all in the ${where}`);
      assert.deepEqual([...pos].sort((a, b) => a - b), pos, `${name}: same order in the ${where}`);
    }
  }
});

test('four menus, each short: one feature card and at most two columns of at most six links (2026-12-02: a calm, uncluttered site)', () => {
  assert.deepEqual(Object.keys(MENUS), ['tools', 'launches', 'makers', 'about']);
  for (const [id, html] of Object.entries(MENUS)) {
    assert.equal((html.match(/class="mm-feat"/g) || []).length, 1, `${id}: one feature card`);
    const hrefs = [...html.split('class="mm-panel"')[1].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(hrefs).size, hrefs.length, `${id}: no link twice in one menu`);
    const cols = html.split('<div class="mm-col">').slice(1);
    assert.ok(cols.length >= 1 && cols.length <= 2, `${id}: one or two columns`);
    for (const c of cols) assert.ok((c.match(/<a href=/g) || []).length <= 6, `${id}: at most six links a column`);
  }
});

test("the Launches menu is about launches only; audiences and setups are /tools/ chips, not menu items", () => {
  for (const [href] of [...NAV.ABOUT_LINKS, ...NAV.MAKER_LINKS]) assert.ok(!MENUS.launches.includes(`href="${href}"`), href);
  for (const [href] of [...NAV.AUDIENCE_LINKS, ...NAV.SETUP_LINKS.filter(([h]) => !NAV.GUIDE_LINKS.some(([g]) => g === h))]) {
    assert.ok(!Object.values(MENUS).join('').includes(`href="${href.replace(/&/g, '&amp;')}"`), `${href}: not in the menus`);
  }
});
