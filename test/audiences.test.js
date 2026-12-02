// More audiences (AUDIENCES in public/assets/tools.js): browse-only views on top of the three Launch Week categories
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROWS, CATEGORIES, AUDIENCES, ALSO_FOR, LIVE_AUDIENCES, FOR_OPTIONS, MIN_AUDIENCE } from '../public/assets/tools.js';
import { parseFilters, filterQuery, matchesRow } from '../public/assets/launch-filters.js';
import { headerHtml } from '../lib/header.js';
import { footerHtml } from '../lib/footer.js';
import { MARK } from '../lib/layout.js';
import { renderToolsPage } from '../lib/tools-page.js';
const AUD = { biz: '/collection/small-businesses/', job: '/collection/job-seekers/', sec: '/collection/security-teams/', dev: '/collection/developers/', research: '/collection/researchers-and-writers/', creators: '/collection/creators-and-marketers/' };   // the audience pages the menus link to (2026-12-01)

const list = renderToolsPage();
const shown = key => ROWS.filter(r => matchesRow(r, parseFilters(`?for=${key}`)));

test('every tool tagged with an audience is listed, once per audience', () => {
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

test('the /tools/ chips, the header and the footer offer exactly the live views', () => {
  const tabs = [...list.slice(list.indexOf('aria-label="Filter the tools">')).matchAll(/<a class="tp-chip[^"]*" href="\/tools\/(?:\?for=([a-z]+))?"/g)].map(m => m[1] || 'all');
  assert.deepEqual(tabs, ['all', ...Object.keys(FOR_OPTIONS)]);
  for (const html of [headerHtml(MARK), footerHtml(2026)]) {
    for (const [key, label] of Object.entries(FOR_OPTIONS)) assert.ok(html.includes(`<a href="${AUD[key]}">${label.replace(/&/g, '&amp;')}</a>`), `${key}`);
    for (const key of Object.keys(AUDIENCES)) if (!Object.hasOwn(LIVE_AUDIENCES, key)) assert.ok(!html.includes(`?for=${key}"`), `${key} is hidden`);
  }
});

test('the homepage "Or browse by who you are" cards are every live view, each with a blurb and its run-free count', async () => {
  const { homeAudiencesHtml, AUDIENCE_BLURBS } = await import('../lib/categories.js');
  const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.ok(home.includes(`<!-- audiences:start -->\n    ${homeAudiencesHtml()}\n    <!-- audiences:end -->`), 'run npm run build:home');
  for (const key of Object.keys(FOR_OPTIONS)) {
    assert.ok(AUDIENCE_BLURBS[key], `${key}: a blurb`);
    assert.ok(homeAudiencesHtml().includes(`<a class="cat" href="/tools/?for=${key}&amp;free=1"><span class="k">${shown(key).length} tools</span>`), key);
  }
});
