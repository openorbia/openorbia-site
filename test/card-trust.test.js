// The tool card's trust signals (lib/tool-card.js): the Verified Free badge, only for tools that meet the standard today, and how long
// ago the docs were checked, coloured by freshness.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toolCard, checkedAgo } from '../lib/tool-card.js';
import { verifiedFree } from '../lib/verified-free.js';
import { TOOLS } from '../public/assets/tools.js';

const at = iso => Date.parse(`${iso}T15:00:00Z`);

test('checked-ago words and colours: fresh up to a month, aging up to 3 months, then due for a recheck', () => {
  const now = at('2026-12-14');
  assert.deepEqual(checkedAgo('2026-12-14', now), { days: 0, words: 'today', level: 'fresh' });
  assert.equal(checkedAgo('2026-12-13', now).words, 'yesterday');
  // whatever the hour: a check on the 13th is "yesterday" from 00:00 to 23:59 UTC on the 14th
  for (const t of ['2026-12-14T00:00:00Z', '2026-12-14T06:25:00Z', '2026-12-14T23:59:59Z']) assert.equal(checkedAgo('2026-12-13', Date.parse(t)).words, 'yesterday', t);
  assert.equal(checkedAgo('2026-12-14', Date.parse('2026-12-14T00:00:01Z')).words, 'today');
  assert.equal(checkedAgo('2026-12-05', now).words, '9 days ago');
  assert.equal(checkedAgo('2026-11-23', now).words, '3 weeks ago');
  assert.equal(checkedAgo('2026-11-13', now).level, 'fresh');
  assert.equal(checkedAgo('2026-11-12', now).level, 'aging');
  assert.equal(checkedAgo('2026-09-13', now).level, 'aging');
  assert.equal(checkedAgo('2026-09-12', now).level, 'due');
  assert.equal(checkedAgo('2026-06-14', now).words, '6 months ago');
  assert.equal(checkedAgo('', now), null);
  assert.equal(checkedAgo('2026-12-20', now).days, 0, 'never in the future');
});

test('the Verified Free badge is on exactly the cards of tools that meet the standard', () => {
  const now = Date.now();
  let shown = 0;
  for (const t of TOOLS) {
    const has = toolCard(t, [], now).includes('<p class="tp-vf"><a href="/verified-free/"');
    assert.equal(has, verifiedFree(t, now).ok, t.slug);
    if (has) shown++;
  }
  assert.ok(shown > 0);
});

test('the badge goes when a tool’s check grows older than 3 months, and the label says it is due', () => {
  const t = TOOLS.find(x => verifiedFree(x).ok);
  const later = Date.parse(`${t.facts.lastChecked}T12:00:00Z`) + 100 * 864e5;
  const card = toolCard(t, [], later);
  assert.ok(!card.includes('class="tp-vf"'));
  assert.ok(card.includes('tp-chk tp-chk-due') && card.includes(', due for a recheck</p>'));
});

test('the founder’s own tools never get the badge, and the label keeps saying "Docs checked", never "tested"', () => {
  for (const t of TOOLS.filter(x => x.founder)) assert.ok(!toolCard(t).includes('class="tp-vf"'), t.slug);
  for (const t of TOOLS) assert.ok(!/tp-chk[^<]*tested/i.test(toolCard(t)), t.slug);
});

// 2026-12-14: the category and collection pages called tools.map(toolCard), which passed the index and the array as `why` and `now`,
// so every card there read "Docs checked NaN months ago" and lost its Verified Free badge.
test('every page that lists cards shows a real age and the badge: no NaN, whatever arguments the card gets', async () => {
  const { MAIN_CATEGORIES, renderCategory } = await import('../lib/categories.js');
  const { COLLECTIONS, renderCollection } = await import('../lib/collections.js');
  const pages = [...MAIN_CATEGORIES.map(renderCategory), ...COLLECTIONS.map(renderCollection)];
  for (const html of pages) {
    assert.ok(!/NaN|undefined/.test(html.match(/<ul class="tp-grid">[\s\S]*<\/ul>/)?.[0] || ''), 'no NaN or undefined in the cards');
    assert.match(html, /Docs checked <time datetime="\d{4}-\d{2}-\d{2}"[^>]*>(today|yesterday|\d+ (days|weeks|months) ago)<\/time>/);
  }
  assert.ok(pages.some(h => h.includes('class="tp-vf"')), 'the Verified Free badge shows on these pages too');
  const t = TOOLS.find(x => verifiedFree(x).ok);
  assert.equal([t].map(toolCard)[0], toolCard(t), 'called through map, the card is the same as called directly');
});
