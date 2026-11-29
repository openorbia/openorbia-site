// The Free AI Index (lib/free-ai-index.js, lib/free-ai-index-data.js, data/free-ai-index.json): today's numbers counted from the
// Launch List, past versions built from its git history, every page and the JSON from that data only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOOLS } from '../public/assets/tools.js';
import { indexCounts, diffVersions, toolsSourceHash, TRACKED } from '../lib/free-ai-index-data.js';
import { ENTRIES, VERSION, reportMonths, renderIndex, renderChanges, monthReport, indexPageResponse, indexApiResponse, indexResponse } from '../lib/free-ai-index.js';
import { SLASH_PAGES } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';
import { footerHtml } from '../lib/footer.js';

const HISTORY = JSON.parse(readFileSync(new URL('../data/free-ai-index.json', import.meta.url), 'utf8'));
const NOV_29 = Date.parse('2026-11-29T18:00:00Z');
const noon = d => Date.parse(`${d}T12:00:00Z`);

test('data/free-ai-index.json is built from the current tools.js (run npm run build:index after changing it)', () => {
  const source = readFileSync(new URL('../public/assets/tools.js', import.meta.url), 'utf8');
  assert.equal(HISTORY.toolsHash, toolsSourceHash(source), 'run npm run build:index and commit data/free-ai-index.json');
  assert.equal(toolsSourceHash('a?v=123\r\nb'), toolsSourceHash('a?v=999\nb'), 'the asset stamp and line endings do not count');
  const last = ENTRIES.at(-1);
  assert.deepEqual(last.counts, indexCounts(TOOLS, noon(last.date)), 'the latest version is today\'s Launch List');
  assert.equal(VERSION, last.date);
  for (let i = 1; i < ENTRIES.length; i++) assert.ok(ENTRIES[i - 1].date < ENTRIES[i].date, 'one version per day, in order');
  assert.equal(ENTRIES[0].added.length, ENTRIES[0].counts.tools, 'the first version adds every tool');
});

test('counts and diffs: card, paid service, re-check window, added, removed, changed fields', () => {
  const t = (slug, facts, extra = {}) => ({ slug, name: slug.toUpperCase(), category: 'biz', badge: 'os', license: 'MIT', localAI: true, facts, ...extra });
  const a = [t('a', { cardRequired: 'no', paidDeps: { level: 'none' }, lastChecked: '2026-11-01', freeTier: 'Free' }), t('b', { cardRequired: 'unknown' }, { badge: 'fsh', localAI: false, category: 'sec' })];
  const c = indexCounts(a, noon('2026-12-01'));
  assert.deepEqual(c.card, { no: 1, yes: 0, notConfirmed: 1 });
  assert.deepEqual(c.paidService, { none: 1, optional: 0, required: 0, notStated: 1 });
  assert.deepEqual([c.localAI, c.openSource, c.checkedWithin3Months, c.audiences.sec], [1, 1, 1, 1]);
  assert.equal(indexCounts(a, noon('2027-03-01')).checkedWithin3Months, 0, 'older than 92 days');
  const b = [t('a', { cardRequired: 'yes', paidDeps: { level: 'none' }, lastChecked: '2026-11-20', freeTier: 'Free trial' }), t('c', {})];
  const d = diffVersions(a, b);
  assert.deepEqual(d.added, [{ slug: 'c', name: 'C' }]);
  assert.deepEqual(d.removed, [{ slug: 'b', name: 'B' }]);
  assert.deepEqual(d.changed, [{ slug: 'a', name: 'A', fields: [{ field: 'freeTier', from: 'Free', to: 'Free trial' }, { field: 'cardRequired', from: 'no', to: 'yes' }] }]);
  assert.equal(d.rechecked, 1);
  assert.deepEqual(diffVersions(null, b).added.length, 2);
  for (const e of ENTRIES) for (const ch of e.changed) for (const f of ch.fields) assert.ok(Object.hasOwn(TRACKED, f.field));
});

test('/free-ai-index/: today\'s numbers from the Launch List, the version, both downloads, and what a change means', () => {
  const html = renderIndex(NOV_29);
  const c = indexCounts(TOOLS, NOV_29);
  assert.ok(html.includes(`Version ${VERSION}`));
  assert.ok(html.includes(`<dt>Tools on the Launch List</dt><dd><b>${c.tools}</b>`));
  assert.ok(html.includes(`<dt>No card needed</dt><dd><b>${c.card.no}</b>`));
  assert.ok(html.includes(`<dt>Need a paid service</dt><dd><b>${c.paidService.required}</b>`));
  assert.ok(html.includes(`<dt>Work with local AI</dt><dd><b>${c.localAI}</b>`));
  assert.ok(html.includes('href="/api/tools.json"') && html.includes('href="/api/free-ai-index.json"'));
  assert.ok(html.includes("we don't claim which"), 'a change is not presented as a maker cutting a free tier');
  assert.ok(html.includes('href="/free-ai-index/2026-11/"') && html.includes('href="/free-ai-index/2026-10/"'));
  assert.ok(!/<script(?![^>]*type="application\/ld\+json")[^>]*>[^<]/i.test(html), 'no inline script');
  assert.equal(indexResponse({ now: NOV_29 }).status, 200);
});

test('/free-ai-index/changes/: every version, with the old and new wording of each changed fact', () => {
  const html = renderChanges();
  for (const e of ENTRIES) assert.ok(html.includes(`datetime="${e.date}"`), e.date);
  const ch = ENTRIES.flatMap(e => e.changed)[0];
  if (ch) assert.ok(html.includes(`${TRACKED[ch.fields[0].field]} changed from “`), 'old → new wording');
  assert.equal(indexPageResponse({ params: { page: 'changes' }, now: NOV_29 }).status, 200);
});

test('monthly report: from the first version\'s month to now; a running month says so; others are 404', async () => {
  assert.deepEqual(reportMonths(NOV_29), ['2026-10', '2026-11']);
  const nov = monthReport('2026-11', NOV_29);
  assert.ok(nov.running && nov.before, 'November compares with the end of October');
  assert.equal(nov.added, ENTRIES.filter(e => e.date.startsWith('2026-11')).reduce((s, e) => s + e.added.length, 0));
  const novHtml = await indexPageResponse({ params: { page: '2026-11' }, now: NOV_29 }).text();
  assert.ok(novHtml.includes('month in progress') && novHtml.includes('so far, as of'));
  const oct = await indexPageResponse({ params: { page: '2026-10' }, now: NOV_29 }).text();
  assert.ok(oct.includes('The Index starts in October 2026') && oct.includes('at the end of October 2026'));
  assert.ok(!monthReport('2026-10', NOV_29).running);
  for (const p of ['2026-12', '2026-09', '2026-13', 'nope', '']) assert.equal(indexPageResponse({ params: { page: p }, now: NOV_29 }).status, 404, p);
});

test('/api/free-ai-index.json: the version history as open JSON', async () => {
  const res = indexApiResponse();
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  const body = await res.json();
  assert.equal(body.version, VERSION);
  assert.deepEqual(body.entries, ENTRIES);
});

test('routes: trailing-slash redirects, the sitemap and the footer', () => {
  for (const p of ['/free-ai-index', '/free-ai-index/changes', '/free-ai-index/2026-11']) assert.ok(SLASH_PAGES.test(p), p);
  const xml = sitemapXml();
  for (const p of ['/free-ai-index/', '/free-ai-index/changes/', '/free-ai-index/2026-10/']) assert.ok(xml.includes(`<loc>https://openorbia.com${p}</loc>`), p);
  assert.ok(footerHtml(2026).includes('<a href="/free-ai-index/">Free AI Index</a>'));
});
