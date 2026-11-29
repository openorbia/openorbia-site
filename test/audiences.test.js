// More audiences (AUDIENCES in public/assets/tools.js): browse-only views on top of the three Launch Week categories
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROWS, CATEGORIES, AUDIENCES, ALSO_FOR, LIVE_AUDIENCES, FOR_OPTIONS, MIN_AUDIENCE } from '../public/assets/tools.js';
import { parseFilters, filterQuery, matchesRow } from '../public/assets/launch-filters.js';
import { headerHtml } from '../lib/header.js';
import { footerHtml } from '../lib/footer.js';
import { MARK } from '../lib/layout.js';

const list = readFileSync(new URL('../public/launch-list/index.html', import.meta.url), 'utf8');
const shown = key => ROWS.filter(r => matchesRow(r, parseFilters(`?for=${key}`)));

test('every tool tagged with an audience is on the Launch List, once per audience', () => {
  for (const [key, names] of Object.entries(ALSO_FOR)) {
    assert.ok(Object.hasOwn(AUDIENCES, key), key);
    assert.equal(new Set(names).size, names.length, `${key}: no duplicates`);
    for (const n of names) assert.ok(ROWS.some(r => r[0] === n), `${key}: ${n} is listed`);
  }
});

test(`an audience is live only with at least ${MIN_AUDIENCE} tools showing in the default (runs free) view`, () => {
  for (const key of Object.keys(AUDIENCES)) {
    const live = Object.hasOwn(LIVE_AUDIENCES, key);
    assert.equal(live, ALSO_FOR[key].length >= MIN_AUDIENCE, key);
    if (live) assert.ok(shown(key).length >= MIN_AUDIENCE, `${key}: ${shown(key).length} tools show`);
    else assert.deepEqual(parseFilters(`?for=${key}`).for, 'all', `${key}: not live, so the link is ignored`);
  }
  // live since 2026-11-29, with ComfyUI, InvokeAI, Krita AI Diffusion and Buzz added to the list
  assert.ok(Object.hasOwn(LIVE_AUDIENCES, 'creators'), 'Creators & marketers is live');
});

test('an audience view shows its tools from any category, and round-trips through the address bar', () => {
  for (const key of Object.keys(LIVE_AUDIENCES)) {
    const names = shown(key).map(r => r[0]);
    for (const n of names) assert.ok(ALSO_FOR[key].includes(n), `${key}: ${n}`);
    assert.equal(filterQuery(parseFilters(`?for=${key}`)), `?for=${key}`);
  }
  assert.ok(new Set(shown('dev').map(r => r[3])).size > 1, 'Developers spans more than one category');
});

test('Launch Week still votes in the three categories only', () => {
  assert.deepEqual(Object.keys(CATEGORIES), ['biz', 'job', 'sec']);
  for (const r of ROWS) assert.ok(Object.hasOwn(CATEGORIES, r[3]), r[0]);
});

test('the Launch List tabs, the header and the footer offer exactly the live views', () => {
  const tabs = [...list.matchAll(/<button class="tab" data-c="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(tabs, ['all', ...Object.keys(FOR_OPTIONS)]);
  for (const html of [headerHtml(MARK), footerHtml(2026)]) {
    for (const [key, label] of Object.entries(FOR_OPTIONS)) assert.ok(html.includes(`<a href="/launch-list/?for=${key}">${label.replace(/&/g, '&amp;')}</a>`), `${key}`);
    for (const key of Object.keys(AUDIENCES)) if (!Object.hasOwn(LIVE_AUDIENCES, key)) assert.ok(!html.includes(`?for=${key}"`), `${key} is hidden`);
  }
});
