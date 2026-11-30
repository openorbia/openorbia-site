// Wording that says only what is true: the homepage lineup box, how launching works, the Small businesses card, the waitlist
// default and the hero badge; Jan's tagline; and the tool page labels (Skill level, Steps checked, Facts checked).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { launchOpensAt, lineupAnnouncedAt, weekdayLabel, LINEUP_DAYS_BEFORE } from '../lib/time.js';
import { lineupHtml } from '../scripts/build-home.mjs';
import { FIRST_LAUNCH_WEEK } from '../lib/site.js';
import { toolBySlug, TOOLS } from '../public/assets/tools.js';
import { renderTool } from '../lib/tool-pages.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const home = file('public/index.html');

test('no lineup yet: the box offers it by email, with the date it is announced (launch day minus 5 days, from lib/time.js)', () => {
  // after the makers' deadline (the Monday before launch), so the lineup can include everyone who made it
  const at = lineupAnnouncedAt(FIRST_LAUNCH_WEEK.date);
  assert.equal(LINEUP_DAYS_BEFORE, 5);
  assert.equal(weekdayLabel(at), 'Wednesday, Nov 18');
  assert.ok(at > launchOpensAt(FIRST_LAUNCH_WEEK.date) - 7 * 864e5, 'after the Monday deadline');
  assert.ok(home.includes(lineupHtml()), 'the page carries the computed line (npm run build:home writes it)');
  assert.ok(home.includes('<p class="week-lineup" data-lineup-date>Launch Week 1: Monday, Nov 23 – Sunday, Nov 29, 2026</p>'));
  // calendar arithmetic: a launch the Monday after a daylight saving change still gets the Wednesday before it
  assert.equal(weekdayLabel(lineupAnnouncedAt('2027-03-15')), 'Wednesday, Mar 10');
  assert.ok(Number.isNaN(lineupAnnouncedAt('not-a-date')));
  assert.ok(home.includes('<a class="btn ghost" href="/launches/" data-lineup-cta>See this week\'s launches →</a>'));
  assert.ok(home.includes('<section class="join" id="join"'), 'the signup box is still on the page');
  assert.ok(!home.includes('>See the lineup →<'), 'no lineup link before there is a lineup');
});

// Run launch.js's homepage part against a fake page and a fake /api/launches answer
function runWeek(apiAnswer) {
  const cta = { href: '#join', textContent: 'Get the lineup by email' };
  let dateRemoved = false;
  const nodes = { '[data-lineup-cta]': cta, '[data-lineup-date]': { remove: () => { dateRemoved = true; } } };
  const root = { querySelector: s => nodes[s] || null, replaceChildren() {} };
  const ctx = {
    document: { getElementById: id => (id === 'week-live' ? root : null), addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, createElement: () => ({ append() {}, setAttribute() {}, dataset: {} }) },
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(apiAnswer) }), setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
    navigator: {}, getSelection: () => ({}), WeakMap, Date, Number, String, Math, JSON, URL, Intl, Set, console, location: { pathname: '/' },
  };
  ctx.window = ctx;
  vm.runInNewContext(file('public/assets/launch.js'), ctx);
  return new Promise(r => setTimeout(() => r({ cta, dateRemoved }), 20));
}

test('once the week has launches, the box shows "See the lineup" again; with none it keeps the email offer', async () => {
  // changed 2026-11-14: the homepage now lists up to 6 of the lineup, so with 12 the button offers all 12
  const launches = Array.from({ length: 6 }, (_, i) => ({ slug: `t${i}`, name: `T${i}`, tagline: 't', category_name: 'Small businesses' }));
  const withLineup = await runWeek({ ok: true, week: 1, open: false, total: 12, label: 'Monday, Nov 23, 2026', now: 0, launches });
  assert.equal(withLineup.cta.textContent, 'See all 12 launches →');
  assert.equal(withLineup.cta.href, '/launches/');
  assert.ok(withLineup.dateRemoved);
  const none = await runWeek({ ok: true, week: 1, open: false, total: 0, label: 'Monday, Nov 23, 2026', now: 0, launches: [] });
  assert.equal(none.cta.textContent, 'Get the lineup by email');
  assert.ok(!none.dateRemoved);
});

test('homepage copy says only what is true', () => {
  assert.ok(home.includes("The community ranks each week's launches. Every launch gets a badge. The week's top three lead the results."));
  assert.ok(!home.includes('The top three earn a badge.'));
  assert.ok(home.includes('<p>Free AI for private chat, automation, transcription and images.</p>'));
  assert.ok(!/replaces paid software/i.test(home));
});

// changed 2026-11-29 (founder): the signup is for readers only; makers launch from the For makers box
test('the signup is for readers only: a hidden reader role, no tool field and no maker choice, and the script copes without them', () => {
  const form = home.slice(home.indexOf('<form id="wl"'), home.indexOf('</form>', home.indexOf('<form id="wl"')));
  assert.ok(form.includes('<input type="hidden" name="role" value="reader">'));
  assert.ok(!form.includes('value="maker"') && !form.includes('id="toolRow"') && !form.includes('Submit via GitHub'));
  const js = file('public/assets/home.js');
  assert.ok(js.includes("const syncTool=()=>{if(toolRow)toolRow.hidden=form.role.value!=='maker';};") && js.includes("tool=form.tool?form.tool.value.trim():'';"));
});

test('hero: one badge, short enough for one line (launch.js puts in the week and its state); the week box keeps its heading but no second pill', () => {
  assert.ok(home.includes('<span class="badge" id="hero-week"><i></i><span data-week-text>New launches every Monday</span></span>'));
  assert.ok(home.includes('<h2 id="week-h">This week\'s launches</h2>'));
  assert.ok(!home.includes('id="week-badge"'));
});

test('no tagline makes a claim the facts do not back (approved rewrites, 2026-11-06)', () => {
  const CLAIMS = /\b(zero setup|fully private|fully autonomous|nothing leaves|replaces?|best|no limits|privacy-first|friendly|modern|any AI model|verified against intel|private ChatGPT)\b|100%/i;
  assert.deepEqual(TOOLS.filter(t => CLAIMS.test(t.description)).map(t => `${t.name}: ${t.description}`), []);
  assert.equal(toolBySlug('ollama').description, 'Run open AI models on your own computer or server.');
  assert.equal(toolBySlug('pentagi').description, 'Self-hosted multi-agent system for automated pentests on systems you are authorized to test.');
});

test('Jan\'s tagline is factual, and tool pages label the skill level and both dates plainly', () => {
  const jan = toolBySlug('jan');
  assert.equal(jan.description, 'Offline desktop app for chatting with local AI models');
  const html = renderTool(jan);
  assert.ok(html.includes('<div><dt>Skill level</dt><dd>Basic</dd></div>'));
  assert.ok(html.indexOf('<dt>Skill level</dt>') > html.indexOf('id="side-h"'), 'in At a glance');
  assert.ok(!html.slice(html.indexOf('id="docs-h"'), html.indexOf('</section>', html.indexOf('id="docs-h"'))).includes('Level'), 'not under Paid parts');
  assert.match(html, /· First result checked [A-Z][a-z]{2} \d{1,2}, \d{4}<\/p>/);
  assert.match(html, /<p class="ff-checked">Free facts checked [A-Z][a-z]{2} \d{1,2}, \d{4}<\/p>/);
  assert.ok(!html.includes('Steps checked'));
  assert.ok(!html.includes('Last checked'));
});
