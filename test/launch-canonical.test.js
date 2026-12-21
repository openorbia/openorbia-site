import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { launchCanonicalPath, launchHasOtherCanonical } from '../lib/launch-canonical.js';
import { launchResponse } from '../lib/pages.js';
import { sitemapResponse } from '../lib/seo.js';
import { launchOpensAt, launchClosesAt } from '../lib/time.js';
import { toolBySlug } from '../public/assets/tools.js';
import { createDb, addLaunch } from './helpers/d1.js';

// a real directory tool, so its launch has a /tool/ page to point to
const TOOL = 'ollama';
const DATE = '2026-11-23';
const DURING = launchOpensAt(DATE) + 3600_000;
const AFTER = launchClosesAt(DATE) + 1000;

let db, env;
beforeEach(() => { db = createDb(); env = { DB: db }; });

const canonicalOf = html => (html.match(/<link rel="canonical" href="([^"]+)">/) || [])[1];
const ogUrlOf = html => (html.match(/<meta property="og:url" content="([^"]+)">/) || [])[1];

test('the fixture tool is in the directory and a made-up one is not', () => {
  assert.ok(toolBySlug(TOOL));
  assert.equal(toolBySlug('no-such-tool-xyz'), null);
});

test('a launch page is its own canonical before and during its week', () => {
  const launch = { slug: TOOL, launch_date: DATE };
  assert.equal(launchCanonicalPath(launch, launchOpensAt(DATE) - 1000), `/launch/${TOOL}/`);
  assert.equal(launchCanonicalPath(launch, DURING), `/launch/${TOOL}/`);
  assert.equal(launchCanonicalPath(launch, launchClosesAt(DATE) - 1), `/launch/${TOOL}/`);
  assert.equal(launchHasOtherCanonical(launch, DURING), false);
});

test('after its week, a launch with a directory page names the /tool/ page as canonical', () => {
  const launch = { slug: TOOL, launch_date: DATE };
  assert.equal(launchCanonicalPath(launch, AFTER), `/tool/${TOOL}/`);
  assert.equal(launchHasOtherCanonical(launch, AFTER), true);
});

test('after its week, a launch with no directory page stays its own canonical', () => {
  const launch = { slug: 'no-such-tool-xyz', launch_date: DATE };
  assert.equal(launchCanonicalPath(launch, AFTER), '/launch/no-such-tool-xyz/');
  assert.equal(launchHasOtherCanonical(launch, AFTER), false);
});

test('a launch with a date that cannot be read stays its own canonical', () => {
  assert.equal(launchCanonicalPath({ slug: TOOL, launch_date: 'not-a-date' }, AFTER), `/launch/${TOOL}/`);
});

test('the rendered launch page carries the canonical and og:url for its phase', async () => {
  addLaunch(db, { slug: TOOL, name: 'Ollama', launch_date: DATE });
  const req = new Request(`https://www.openorbia.com/launch/${TOOL}/`);
  const during = await (await launchResponse({ request: req, env, params: { slug: TOOL }, now: DURING })).text();
  assert.equal(canonicalOf(during), `https://www.openorbia.com/launch/${TOOL}/`);
  assert.equal(ogUrlOf(during), `https://www.openorbia.com/launch/${TOOL}/`);
  const after = await (await launchResponse({ request: req, env, params: { slug: TOOL }, now: AFTER })).text();
  assert.equal(canonicalOf(after), `https://www.openorbia.com/tool/${TOOL}/`);
  assert.equal(ogUrlOf(after), `https://www.openorbia.com/tool/${TOOL}/`);
  assert.doesNotMatch(after, /name="robots"/, 'the page itself stays open to search engines');
});

test('the sitemap drops a finished launch that points to its /tool/ page, and keeps the rest', async () => {
  addLaunch(db, { slug: TOOL, name: 'Ollama', launch_date: DATE });
  addLaunch(db, { slug: 'no-such-tool-xyz', name: 'Only A Launch', launch_date: DATE });
  const during = await (await sitemapResponse({ env, now: DURING })).text();
  assert.match(during, new RegExp(`/launch/${TOOL}/<`));
  const after = await (await sitemapResponse({ env, now: AFTER })).text();
  assert.doesNotMatch(after, new RegExp(`/launch/${TOOL}/<`));
  assert.match(after, /\/launch\/no-such-tool-xyz\/</);
  assert.match(after, new RegExp(`/tool/${TOOL}/<`));
});
