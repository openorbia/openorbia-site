import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asset } from '../lib/asset-versions.js';
import { readFileSync } from 'node:fs';
import { parseFilters, filterQuery, matchesRow, emptyFilters, setupKey, SETUP_FILTERS } from '../public/assets/launch-filters.js';
import { needsPaidService, paidSummary, NEEDS_PAID_LABEL, PAID_LEVELS } from '../public/assets/facts.js';
import { ROWS, TOOLS } from '../public/assets/tools.js';
import { renderTool } from '../lib/tool-pages.js';

const root = new URL('../', import.meta.url);
const file = f => readFileSync(new URL(f, root), 'utf8');
const data = JSON.parse(file('data/free-facts.json'));
// Every tool, Runs free turned off, so the other filters can be checked against the whole list
const run = state => ROWS.filter(r => matchesRow(r, { ...emptyFilters(), free: false, ...state }));

// ---- the address bar ----

test('filters are read from and written to the URL: /launch-list/?for=job&setup=browser', () => {
  const s = parseFilters('?for=job&setup=browser');
  assert.deepEqual(s, { ...emptyFilters(), for: 'job', setup: 'browser' });
  assert.equal(filterQuery(s), '?for=job&setup=browser');
  assert.equal(filterQuery(emptyFilters()), '');
  const all = { for: 'sec', setup: 'selfhost', free: false, os: true, local: true, q: 'red team', sort: 'verified' };
  assert.equal(filterQuery(all), '?for=sec&setup=selfhost&free=0&os=1&local=1&q=red+team&sort=verified');
  assert.deepEqual(parseFilters(filterQuery(all)), all, 'what is written can be read back');
});

test('Runs free is on by default: ?free=0 turns it off, and the older ?free=1 links still mean on', () => {
  assert.equal(emptyFilters().free, true);
  assert.equal(parseFilters('').free, true);
  assert.equal(parseFilters('?free=1').free, true);
  assert.equal(parseFilters('?free=0').free, false);
  assert.equal(filterQuery({ ...emptyFilters(), free: false }), '?free=0');
  const required = data.filter(e => e.paidDeps.level === 'required').length;
  assert.equal(ROWS.filter(r => matchesRow(r, emptyFilters())).length, ROWS.length - required, 'the default list leaves out every tool that needs a paid service');
});

test('nothing unknown gets through: bad values are ignored, search text is trimmed and capped', () => {
  assert.deepEqual(parseFilters('?for=hacker&setup=anything&free=yes&os=0&local=true'), emptyFilters());
  assert.deepEqual(parseFilters('?for=__proto__&setup=constructor'), emptyFilters());
  assert.deepEqual(parseFilters('?for=toString&setup=hasOwnProperty', '#constructor'), emptyFilters());
  assert.equal(filterQuery({ ...emptyFilters(), for: '__proto__', setup: 'constructor' }), '');
  assert.equal(setupKey({ setup: 'constructor' }), '');
  assert.equal(setupKey({ setup: '__proto__' }), '');
  assert.equal(parseFilters('?q=%20%20hello%20%20').q, 'hello');
  assert.equal(parseFilters(`?q=${'x'.repeat(500)}`).q.length, 80);
  assert.equal(filterQuery({ ...emptyFilters(), for: 'nope', setup: 'nope' }), '');
  assert.equal(filterQuery({ ...emptyFilters(), q: '   ' }), '');
  assert.equal(filterQuery({ ...emptyFilters(), q: 'a&b=c' }), '?q=a%26b%3Dc', 'search text is encoded');
});

test('the older #biz / #job / #sec links (they are in public posts) still work, and ?for= wins over the hash', () => {
  for (const cat of ['biz', 'job', 'sec']) assert.equal(parseFilters('', `#${cat}`).for, cat);
  assert.equal(parseFilters('', '#nonsense').for, 'all');
  assert.equal(parseFilters('?for=sec', '#job').for, 'sec');
  assert.equal(parseFilters('?setup=desktop', '#biz').for, 'biz', 'other filters do not hide the hash');
  assert.equal(parseFilters('?for=bogus', '#job').for, 'all', 'a broken ?for= is not silently replaced');
});

// ---- the filters ----

test('Setup: every tool is in exactly one of No install / Desktop app / Self-hosted (the word the menus use)', () => {
  assert.deepEqual(Object.values(SETUP_FILTERS), ['No install', 'Desktop app', 'Self-hosted']);
  assert.equal(setupKey({ setup: 'Browser, ready to use' }), 'browser');
  assert.equal(setupKey({ setup: 'Desktop app' }), 'desktop');
  assert.equal(setupKey({ setup: 'Install & self-host' }), 'selfhost');
  assert.equal(setupKey({}), '');
  const counts = Object.keys(SETUP_FILTERS).map(k => run({ setup: k }).length);
  assert.equal(counts.reduce((a, b) => a + b, 0), ROWS.length, 'the three groups add up to every tool');
  for (const row of ROWS) assert.equal(Object.keys(SETUP_FILTERS).filter(k => matchesRow(row, { ...emptyFilters(), free: false, setup: k })).length, 1, row[0]);
});

test('Runs free hides exactly the tools that need a paid service', () => {
  const required = data.filter(e => e.paidDeps.level === 'required').map(e => e.name).sort();
  const hidden = ROWS.filter(r => !matchesRow(r, { ...emptyFilters(), free: true })).map(r => r[0]).sort();
  assert.deepEqual(hidden, required);
  assert.ok(required.length >= 1);
  assert.equal(run({ free: true }).length, ROWS.length - required.length);
  // a tool that only has an optional paid service, or none, stays
  for (const r of ROWS) if (['none', 'optional'].includes(r[8].paidDeps.level)) assert.ok(matchesRow(r, { ...emptyFilters(), free: true }), r[0]);
});

test('filters combine: for + setup, free + for, the older Open source and local AI chips, and search', () => {
  const jobBrowser = run({ for: 'job', setup: 'browser' });
  assert.ok(jobBrowser.every(r => r[3] === 'job' && setupKey(r[8]) === 'browser'));
  assert.ok(jobBrowser.length <= run({ for: 'job' }).length && jobBrowser.length <= run({ setup: 'browser' }).length);
  const jobFree = run({ for: 'job', free: true });
  assert.ok(jobFree.every(r => !needsPaidService(r[8])) && jobFree.length < run({ for: 'job' }).length, 'a Job Seekers tool needs a paid service');
  assert.ok(run({ os: true }).every(r => r[4] === 'os') && run({ local: true }).every(r => r[6]));
  assert.deepEqual(run({ q: 'ollama' }).map(r => r[0]).includes('Ollama'), true);
  assert.equal(run({ for: 'sec', q: 'zzz-not-a-tool' }).length, 0);
  assert.equal(run({}).length, ROWS.length);
});

// ---- the "Needs paid service" label ----

test('the label is for tools whose paidDeps level is "required", and for no others', () => {
  assert.equal(NEEDS_PAID_LABEL, 'Needs paid service');
  assert.deepEqual(PAID_LEVELS, ['none', 'optional', 'required']);
  assert.equal(needsPaidService({ paidDeps: { level: 'required' } }), true);
  for (const f of [{ paidDeps: { level: 'optional' } }, { paidDeps: { level: 'none' } }, { paidDeps: {} }, {}, null, undefined, 'required']) assert.equal(needsPaidService(f), false);
  const labelled = ROWS.filter(r => needsPaidService(r[8])).map(r => r[0]).sort();
  assert.deepEqual(labelled, data.filter(e => e.paidDeps.level === 'required').map(e => e.name).sort());
});

test('paidSummary reads the level and what it is', () => {
  assert.equal(paidSummary({ paidDeps: { level: 'none', what: 'None' } }), 'None');
  assert.equal(paidSummary({ paidDeps: { level: 'optional', what: 'Ollama (free) or your own OpenAI key' } }), 'Optional: Ollama (free) or your own OpenAI key');
  assert.equal(paidSummary({ paidDeps: { level: 'required', what: 'Paid Claude plan' } }), 'Required: Paid Claude plan');
  assert.equal(paidSummary({ paidDeps: { level: 'weird', what: 'x' } }), '');
  assert.equal(paidSummary({}), '');
  assert.equal(paidSummary(null), '');
});

test('the data file has the docs facts for every listed tool, with sources', () => {
  assert.equal(data.length, 74);   // 3 tools added 2026-11-19; ComfyUI, InvokeAI, Krita AI Diffusion and Buzz added 2026-11-29; 7 Week 2 launches (HOL Guard, Orkas, Akii SEO, Resume Claim Guard, LastBrowser, Chime Scheduler, ALR) added 2026-12-01; UVs Background Remover, Riffwise, Excellent for Mac (closed source, "web:" ids) added 2026-12-01; 13 Launch Week 3 tools added 2026-12-01
  for (const e of data) {
    assert.ok(PAID_LEVELS.includes(e.paidDeps.level) && e.paidDeps.what, e.name);
    assert.equal(e.level, 'basic', e.name);
    assert.ok(e.task && e.task.length <= 80, e.name);
    assert.ok(e.sources.length >= 1 && e.sources.length <= 3 && e.sources.every(u => u.startsWith('https://')), e.name);
    assert.ok(['high', 'medium', 'low'].includes(e.confidence), e.name);
  }
});

// ---- the Launch List page ----

test('the Launch List page has the Setup and Runs free controls, keeps the filters in the URL, and shows the label', () => {
  const html = (file('public/launch-list/index.html') + file('public/assets/launch-list.js'));
  for (const [key, label] of Object.entries(SETUP_FILTERS)) assert.ok(html.includes(`<button class="chip" data-setup="${key}" aria-pressed="false">${label}</button>`), label);
  assert.ok(html.includes('<button class="chip" data-f="free" aria-pressed="true">Runs free</button>'), 'Runs free starts on');
  assert.ok(html.includes('<div class="chips" role="group" aria-label="Setup">'));
  assert.ok(html.includes(`from"${asset('launch-filters.js').replace('/assets/', './')}"`) && html.includes('parseFilters(location.search,location.hash)'), 'the state starts from the URL');
  assert.ok(html.includes('history.replaceState(null,"",location.pathname+filterQuery(st))'), 'and is written back to it');
  assert.ok(html.includes('matchesRow(t,st)'));
  assert.ok(html.includes('needsPaidService(facts)?`<span class="tg paid">${NEEDS_PAID_LABEL}</span>`'), 'the label on the card');
  assert.ok(file('public/assets/launch.css').includes('.tg.paid{') && html.includes('.tg.paid{'));
});

// ---- the tool pages ----

test('tool pages: the label only where a paid service is required, and "Paid parts and sources" with level, paid service, task and sources', () => {
  for (const t of TOOLS) {
    const html = renderTool(t), f = t.facts;
    assert.equal(html.includes('<span class="tg paid">Needs paid service</span>'), f.paidDeps.level === 'required', `${t.name}: label`);
    assert.ok(html.includes('<h2 id="docs-h">Paid parts and sources</h2>'), `${t.name}: heading`);
    // changed 2026-11-06: "Skill level" sits in At a glance, not under Paid parts
    assert.ok(html.includes('<div><dt>Skill level</dt><dd>Basic</dd></div>') && html.indexOf('<dt>Skill level</dt>') > html.indexOf('id="side-h"'), `${t.name}: skill level`);
    assert.ok(!html.includes('<dt>Level</dt>'), `${t.name}: no old Level row`);
    const text = html.replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    assert.ok(text.includes(`<dt>Paid service</dt><dd>${paidSummary(f)}</dd>`), `${t.name}: paid service`);
    assert.ok(text.includes(f.task), `${t.name}: task`);
    for (const url of f.sources) assert.ok(html.includes(`href="${url}"`), `${t.name}: source ${url}`);
    assert.ok(html.includes('href="/launch-list/?for='), `${t.name}: category links use ?for=`);
    assert.ok(!html.includes('/launch-list/#'), `${t.name}: no old #category links`);
  }
});

// ---- sorting (added 2026-12-01 after an outside audit) ----
import { SORTS, sortRows } from '../public/assets/launch-filters.js';
import { slugOf } from '../public/assets/tools.js';

test('sort is read from the address, only the three known keys are accepted, and the default is the list order', () => {
  assert.deepEqual(Object.keys(SORTS), ['verified', 'new', 'az']);
  assert.equal(emptyFilters().sort, '');
  assert.equal(parseFilters('?sort=az').sort, 'az');
  assert.equal(parseFilters('?sort=constructor').sort, '');
  assert.equal(parseFilters('?sort=__proto__').sort, '');
  assert.equal(parseFilters('?sort=popular').sort, '');
  assert.equal(filterQuery({ ...emptyFilters(), sort: 'new' }), '?sort=new');
  assert.equal(filterQuery({ ...emptyFilters(), sort: 'nope' }), '');
});

const row = (name, lastChecked) => [name, 'o/' + name, 'd', 'biz', 'os', 'MIT', 0, 0, lastChecked ? { lastChecked } : {}];

test('sortRows: recently verified first, newest additions first, A to Z; ties and the default keep the list order', () => {
  const a = row('Bravo', '2026-11-01'), b = row('alpha', '2026-11-20'), c = row('Charlie', '2026-11-20'), d = row('Delta', '');
  const rows = [a, b, c, d];
  assert.equal(sortRows(rows, '', {}, slugOf), rows, 'default: untouched');
  assert.equal(sortRows(rows, 'bogus', {}, slugOf), rows);
  assert.deepEqual(sortRows(rows, 'verified', {}, slugOf).map(r => r[0]), ['alpha', 'Charlie', 'Bravo', 'Delta'], 'newest check first, ties in list order, no date last');
  assert.deepEqual(sortRows(rows, 'az', {}, slugOf).map(r => r[0]), ['alpha', 'Bravo', 'Charlie', 'Delta'], 'case-insensitive');
  const added = { bravo: '2026-10-30', alpha: '2026-11-10', charlie: '2026-11-10' };
  assert.deepEqual(sortRows(rows, 'new', added, slugOf).map(r => r[0]), ['Charlie', 'alpha', 'Bravo', 'Delta'], 'newest day first, later in the list is newer within a day, undated last');
  assert.deepEqual(rows.map(r => r[0]), ['Bravo', 'alpha', 'Charlie', 'Delta'], 'the input is not changed');
});

test('the Launch List page has the sort control, the compare link on every card, and added.js matches the Free AI Index', async () => {
  const page = readFileSync(new URL('../public/launch-list/index.html', import.meta.url), 'utf8');
  assert.match(page, /<select id="sort" aria-label="Sort tools"><option value="">Default order<\/option><option value="verified">Recently verified<\/option><option value="new">Newest additions<\/option><option value="az">A to Z<\/option><\/select>/);
  const { card } = await import('../public/assets/launch-list.js');
  for (const r of ROWS) assert.ok(card(r).includes(`<a class="cmp" href="/compare/?tools=${slugOf(r[0])}">Compare</a>`), r[0]);
  const { addedModule } = await import('../scripts/build-home.mjs');
  assert.equal(readFileSync(new URL('../public/assets/added.js', import.meta.url), 'utf8'), addedModule(), 'run npm run build:home after npm run build:index');
  const { ADDED } = await import('../public/assets/added.js');
  for (const r of ROWS) assert.match(ADDED[slugOf(r[0])] || '', /^\d{4}-\d{2}-\d{2}$/, `${r[0]} has a date it joined the list`);
});

test('the Launch List script imports every name it uses in the browser (these tests do not run the page code)', () => {
  const js = file('public/assets/launch-list.js');
  for (const name of ['sortRows', 'ADDED', 'parseFilters', 'filterQuery', 'matchesRow']) assert.ok(new RegExp(String.raw`import\{[^}]*\b` + name + String.raw`\b[^}]*\}from`).test(js), `${name} is imported`);
});
