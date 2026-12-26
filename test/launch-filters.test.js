import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asset } from '../lib/asset-versions.js';
import { readFileSync, existsSync } from 'node:fs';
import { renderToolsPage, toolsState, toolsMatching, claimHref } from '../lib/tools-page.js';
import { ADDED } from '../public/assets/added.js';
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
  assert.equal(data.length, 354);   // 3 tools added 2026-11-19; ComfyUI, InvokeAI, Krita AI Diffusion and Buzz added 2026-11-29; 7 Week 2 launches (HOL Guard, Orkas, Akii SEO, Resume Claim Guard, LastBrowser, Chime Scheduler, ALR) added 2026-12-01; UVs Background Remover, Riffwise, Excellent for Mac (closed source, "web:" ids) added 2026-12-01; 13 Launch Week 3 tools added 2026-12-01; 5 security tools (Giskard, Presidio, Inspect AI, Granite Guardian, Adversarial Robustness Toolbox) added 2026-12-13; 25 candidate tools (batch 2) added 2026-12-13; 50 candidate tools (batch 3) added 2026-12-13; 50 candidate tools (batch 4) added 2026-12-13; 40 candidate tools (batch 5) added 2026-12-13; 48 website-only tools (batch 6) added 2026-12-13; 32 website-only tools (batch 7) added 2026-12-13; 3 website-only tools (batch 8) added 2026-12-13; Agenterm and Selvedge (maker submissions #95, #66) added 2026-12-13; 8 removed 2026-12-13 (6 archived repos: Flowise, Pot, Open Deep Research, UI-TARS Desktop, Tabby, Chainlit; DeepSeek V3.2 and Kokoro not updated in 6 months, models included); Kaeso and OSTUM Desktop (maker submissions #27, #65) added 2026-12-13; 21 launched tools (RefineCV from Week 2, 20 from Week 4) added 2026-12-21; Pepys Transcribe (maker submission) added 2026-12-26
  for (const e of data) {
    assert.ok(PAID_LEVELS.includes(e.paidDeps.level) && e.paidDeps.what, e.name);
    assert.equal(e.level, 'basic', e.name);
    assert.ok(e.task && e.task.length <= 80, e.name);
    assert.ok(e.sources.length >= 1 && e.sources.length <= 3 && e.sources.every(u => u.startsWith('https://')), e.name);
    assert.ok(['high', 'medium', 'low'].includes(e.confidence), e.name);
  }
});

// ---- /tools/ (the Launch List page until 2026-12-02, now a 301 to /tools/) ----

test('/tools/ has the Setup and Runs free chips, keeps the filters in the URL, and shows the label', () => {
  const html = renderToolsPage('?for=job&q=resume');
  for (const [key, label] of Object.entries(SETUP_FILTERS)) assert.ok(html.includes(`<a rel="nofollow" class="tp-chip" href="/tools/?setup=${key}&amp;q=resume">${label}</a>`), label);
  assert.ok(renderToolsPage().includes('<a rel="nofollow" class="tp-chip" href="/tools/?free=1">Runs free</a>'), 'Runs free starts off on /tools/');
  assert.ok(renderToolsPage('?free=1').includes('<a rel="nofollow" class="tp-chip on" href="/tools/?free=1" aria-current="true">Runs free</a>'));
  assert.ok(html.includes('<input type="hidden" name="for" value="job">'), 'a new search keeps the chips that are on');
  assert.deepEqual(toolsMatching(toolsState('?for=job&q=resume')).map(t => t.slug), ROWS.filter(r => matchesRow(r, { ...parseFilters('?for=job&q=resume'), free: false })).map(r => slugOf(r[0])));
  assert.ok(renderToolsPage().includes('<span class="tg paid">Needs paid service</span>'), 'the label on the card');
  assert.ok(file('public/assets/launch.css').includes('.tg.paid{'));
});

test('/launch-list/ answers 301 to /tools/ with the same query, for any method, with or without the slash', async () => {
  const { onRequest } = await import('../functions/launch-list/index.js');
  for (const [from, to] of [['/launch-list/', '/tools/'], ['/launch-list', '/tools/'], ['/launch-list/?for=job&q=resume', '/tools/?for=job&q=resume'], ['/launch-list/?for=sec&setup=selfhost&free=0&sort=new', '/tools/?for=sec&setup=selfhost&free=0&sort=new']]) {
    const res = onRequest({ request: new Request(`https://www.openorbia.com${from}`) });
    assert.equal(res.status, 301, from);
    assert.equal(res.headers.get('location'), to, from);
  }
  assert.equal(onRequest({ request: new Request('https://www.openorbia.com/launch-list/?q=x', { method: 'HEAD' }) }).status, 301);
  assert.ok(existsSync(new URL('../functions/launch-list/_middleware.js', import.meta.url)), 'with the security headers');
  assert.ok(!existsSync(new URL('../public/launch-list/index.html', import.meta.url)) && !existsSync(new URL('../public/assets/launch-list.js', import.meta.url)), 'the old page and its script are gone');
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
    assert.ok(html.includes('href="/tools/?for='), `${t.name}: category links use ?for=`);
    assert.ok(!html.includes('/launch-list/'), `${t.name}: no link to the retired Launch List`);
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

test('/tools/ has the sort links (they work without a script and keep the filters), the compare and claim links on every card, and added.js matches the Free AI Index', async () => {
  const html = renderToolsPage('?for=job');
  assert.ok(html.includes('<nav class="tp-sort" aria-label="Sort the tools"><span class="tp-sort-l">Sort</span><a rel="nofollow" href="/tools/?for=job" class="on" aria-current="true">Default order</a><a rel="nofollow" href="/tools/?for=job&amp;sort=verified">Recently verified</a><a rel="nofollow" href="/tools/?for=job&amp;sort=new">Newest additions</a><a rel="nofollow" href="/tools/?for=job&amp;sort=az">A to Z</a></nav>'));
  assert.ok(renderToolsPage('?sort=az').includes('<a rel="nofollow" href="/tools/?sort=az" class="on" aria-current="true">A to Z</a>'));
  assert.ok(renderToolsPage('?sort=new&q=resume').includes('<input type="hidden" name="sort" value="new">'), 'a new search keeps the order');
  for (const k of Object.keys(SORTS)) assert.deepEqual(toolsMatching(toolsState(`?sort=${k}`)).map(t => t.slug), sortRows(ROWS, k, ADDED, slugOf).map(r => slugOf(r[0])), k);
  const cards = renderToolsPage();
  for (const t of TOOLS) {
    const c = cards.split(`<h2><a href="/tool/${t.slug}/">`)[1].split('</li>')[0];
    assert.ok(c.includes(`<a class="cmp" href="/compare/?tools=${t.slug}">Compare</a>`), `${t.slug}: compare`);
    assert.equal(c.includes(`<a class="claim" href="${claimHref(t).replace(/&/g, '&amp;')}">Claim listing</a>`), !t.founder, `${t.slug}: claim`);
  }
  const { addedModule } = await import('../scripts/build-home.mjs');
  assert.equal(readFileSync(new URL('../public/assets/added.js', import.meta.url), 'utf8'), addedModule(), 'run npm run build:home after npm run build:index');
  for (const r of ROWS) assert.match(ADDED[slugOf(r[0])] || '', /^\d{4}-\d{2}-\d{2}$/, `${r[0]} has a date it joined the list`);
});

test('Claim listing is an email to launch@ naming the tool and where it lives: GitHub, or the website of a closed-source tool', () => {
  const gh = TOOLS.find(t => t.github), web = TOOLS.find(t => !t.github);
  assert.equal(claimHref(gh), 'mailto:launch@openorbia.com?subject=' + encodeURIComponent('Claim listing: ' + gh.name) + '&body=' + encodeURIComponent(`Hi OpenOrbia, I maintain ${gh.name} (https://github.com/${gh.repo}) and would like to claim the listing.`));
  assert.ok(web && decodeURIComponent(claimHref(web)).includes(`(${web.website || web.repo.slice(4)})`), 'a web: tool names its website, never a GitHub address');
  assert.ok(!decodeURIComponent(claimHref(web)).includes('github.com'));
});

test('a sentence searches by its meaningful words, not word for word', async () => {
  const { matchesRow, parseFilters } = await import('../public/assets/launch-filters.js');
  const { ROWS } = await import('../public/assets/tools.js');
  const hits = q => ROWS.filter(r => matchesRow(r, parseFilters(`?q=${encodeURIComponent(q)}`)));
  assert.ok(hits('find a free ai tool for my job').length > 0, 'the sentence from the report finds tools');
  assert.deepEqual(hits('find a free ai tool for my job').map(r => r[0]), hits('job').map(r => r[0]), 'filler and shared words are skipped');
  assert.equal(hits('free ai tool').length, ROWS.filter(r => matchesRow(r, parseFilters(''))).length, 'only filler: nothing is filtered out');
  assert.equal(hits('zzzqqq nothing').length, 0);
  assert.ok(hits('ollama').length >= 1);
});

test('plural and verb forms find each other, and a search with no full match shows the closest tools', async () => {
  const { toolsState, toolsMatching, closestTools, renderToolsPage } = await import('../lib/tools-page.js');
  const st = q => toolsState(`?q=${encodeURIComponent(q)}`);
  assert.ok(toolsMatching(st('image generator')).length > 0, 'generator finds generate/generation');
  assert.equal(toolsMatching(st('i want to summarize documents')).length, 0, 'no tool has every word');
  const close = closestTools(st('i want to summarize documents'));
  assert.ok(close.length > 0 && close.length <= 12);
  assert.deepEqual(closestTools(st('zzzqq nothing')), []);
  assert.deepEqual(closestTools(st('')), []);
  // a sentence is read as filters (lib/understand.js); "Search the exact words instead" (raw=1) gives the closest matches
  const html = renderToolsPage('?q=i+want+to+summarize+documents');
  assert.ok(html.includes('We read this as') && html.includes('class="tp-grid"') && html.includes('Why it fits'));
  const raw = renderToolsPage('?q=i+want+to+summarize+documents&raw=1');
  assert.ok(raw.includes('No tool has every word of') && raw.includes('class="tp-grid"') && !raw.includes('We read this as'));
  assert.ok(!renderToolsPage('?q=ollama').includes('No tool has every word'));
});

test('the home page audience menu offers every audience the Tools page does', () => {
  const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const menu = home.match(/<select name="for">(.*?)<\/select>/)[1];
  return import('../public/assets/tools.js').then(({ FOR_OPTIONS }) => {
    assert.deepEqual([...menu.matchAll(/<option value="([^"]*)"/g)].map(m => m[1]), ['', ...Object.keys(FOR_OPTIONS)]);
  });
});
