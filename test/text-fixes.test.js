// One form for the audience labels everywhere (the ?for= URLs stay biz, job, sec); Meetily's first result and Reactive
// Resume's free tier say what their docs say; the homepage week intro gives the launch time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES, toolBySlug, AUDIENCES as LIST_AUDIENCES } from '../public/assets/tools.js';
import { CATEGORIES as LAUNCH_CATEGORIES } from '../lib/launch-data.js';
import { CATEGORIES as FORM_CATEGORIES, AUDIENCES } from '../lib/forms.js';
import { MENUS } from '../lib/header.js';
import { renderToolsPage } from '../lib/tools-page.js';
import { esc } from '../lib/html.js';
import { staticFooter } from '../scripts/build-home.mjs';
const AUD = { biz: '/collection/small-businesses/', job: '/collection/job-seekers/', sec: '/collection/security-teams/', dev: '/collection/developers/', research: '/collection/researchers-and-writers/', creators: '/collection/creators-and-marketers/' };   // the audience pages the menus link to (2026-12-01)

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const LABELS = { biz: 'Small businesses', job: 'Job seekers', sec: 'Security teams' };
const OLD = ['Small Business', 'Job Seekers', 'Cybersecurity &amp; SOC', 'Cybersecurity & SOC', 'A small business', 'A job seeker', 'A security team'];
const PAGES = ['public/index.html', 'public/404.html', '.github/ISSUE_TEMPLATE/submit-a-tool.yml'];

test('the three audience labels are the same in every list of them', () => {
  assert.deepEqual(CATEGORIES, LABELS);
  assert.deepEqual(LAUNCH_CATEGORIES, { ...LABELS, dev: 'Developers' });   // Launch Week's fourth audience (since 2026-12-02)
  assert.equal(LAUNCH_CATEGORIES.dev, LIST_AUDIENCES.dev);                   // the same label as the Developers browse audience
  assert.equal(FORM_CATEGORIES.dev, LAUNCH_CATEGORIES.dev);
  for (const [k, v] of Object.entries(LABELS)) {
    assert.equal(FORM_CATEGORIES[k], v);
    assert.equal(AUDIENCES[k], v);
  }
});

test('no page, menu, footer or form uses an old audience label, and the ?for= links are unchanged', () => {
  for (const [name, text] of [...PAGES.map(p => [p, file(p)]), ['header menu', MENUS.tools], ['footer', staticFooter()]]) {
    for (const old of OLD) assert.ok(!text.includes(old), `${name}: ${old}`);
  }
  const tools = renderToolsPage();   // the audience chips on /tools/ use the current labels
  for (const k of Object.keys(LABELS)) assert.ok(tools.includes(`href="/tools/?for=${k}"`) && tools.includes(`>${esc(LABELS[k])}</a>`), k);
});

test('Meetily\'s first result and Reactive Resume\'s free tier follow their docs', () => {
  const meetily = toolBySlug('meetily').facts.firstResult.canFinish;
  assert.equal(meetily, 'Record a meeting on your own computer and get a transcript and an AI summary, with transcription on your own computer (summaries stay local with Ollama).');
  const rr = toolBySlug('reactive-resume').facts;
  assert.equal(rr.freeTier, 'All resume features free at rxresu.me; MIT self-host too');
  assert.equal(rr.catch, 'AI writing help needs your own key or Ollama');
  const data = JSON.parse(file('data/free-facts.json'));
  assert.equal(data.find(e => e.repo === 'Zackriya-Solutions/meetily').firstResult.canFinish, meetily);
  assert.equal(data.find(e => e.repo === 'reactive-resume/reactive-resume').freeTier, rr.freeTier);
  assert.ok(!file('public/index.html').includes('audio never leaving your device'));
});

test('the homepage week intro says when launches happen and when voting closes, in Central time', () => {
  assert.ok(file('public/index.html').includes('<p class="week-intro" data-week-intro>New free AI tools launch every Monday. Upvote the ones you\'d use until Sunday at 11:59 PM Central.</p>'));
});

test('the homepage signup box: static text that is true every week (launch.js puts in the live, results or coming state)', () => {
  const home = file('public/index.html');
  const join = home.slice(home.indexOf('<section class="join"'), home.indexOf('<form id="wl"'));
  // changed 2026-11-27: "Launch Week 1 is live" was static and would have outlasted the week (test/homepage-week.test.js)
  assert.ok(join.includes('<span class="badge" id="join-week"><i></i><span data-week-text>Weekly launches</span></span>'));
  assert.ok(join.includes('<p id="join-week-line"><a href="/launches/">See this week\'s free AI tools</a>.</p>'));
  assert.ok(!join.includes('Launch Week 1 is'), 'no week state in the static HTML');
  // changed 2026-11-29: the signup is for readers; makers are pointed to the For makers box below it
  assert.ok(!join.includes("launch your tool for free below"), "the makers pointer lives in the makers bar and box, not here");
  for (const stale of ['Get in before the first launch', 'our first launch week']) assert.ok(!join.includes(stale), stale);
});

test('the one-day birthday line is gone after its day: not in the HTML (search engines indexed it) and no code left for it', () => {
  assert.ok(!file('public/index.html').includes('id="bday"'));
  assert.ok(!/birthday/i.test(file('public/index.html')));
  assert.ok(!file('public/assets/home.js').includes('oneDay'));
});
