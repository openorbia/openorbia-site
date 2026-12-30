import { makerList } from '../lib/maker-handle.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { reportMonths, monthPath } from '../lib/monthly-report.js';
import { readFileSync } from 'node:fs';
import { sitemapXml, sitemapResponse, STATIC_PATHS, TOOL_PATHS, CATEGORY_PATHS, COLLECTION_PATHS, COMPARE_PATHS, ALTERNATIVE_PATHS, BEST_PATHS } from '../lib/seo.js';
import { FINDER_PATHS } from '../lib/finder.js';
import { DIRECTORY_PATHS } from '../lib/directories.js';
import { reportPaths } from '../lib/free-ai-index.js';
import { launchResponse, leaderboardResponse, renderNotFound } from '../lib/pages.js';
import { launchOpensAt } from '../lib/time.js';
import { renderMakers } from '../lib/makers.js';
import { renderHowWeCheck } from '../lib/how-we-check.js';
import { renderTool } from '../lib/tool-pages.js';
import { toolBySlug } from '../public/assets/tools.js';
import { createDb, addLaunch } from './helpers/d1.js';
import { renderToolsPage } from '../lib/tools-page.js';

const root = new URL('../', import.meta.url);
const AFTER = launchOpensAt('2026-11-23') + 2 * 24 * 3600 * 1000;
let db, env;
beforeEach(() => { db = createDb(); env = { DB: db, VOTE_SECRET: 'test-secret-0123456789abcdef' }; });

test('robots.txt allows everything and links to the sitemap', () => {
  const t = readFileSync(new URL('public/robots.txt', root), 'utf8');
  assert.match(t, /^User-agent: \*$/m);
  assert.match(t, /^Allow: \/$/m);
  assert.match(t, /^Sitemap: https:\/\/www\.openorbia\.com\/sitemap\.xml$/m);
  // /go/ is for email and newsletter links, so crawlers are asked to stay out of it; nothing else is disallowed
  assert.deepEqual([...new Set(t.split('\n').filter(l => l.startsWith('Disallow:')))], ['Disallow: /go/']);
  // SEO crawlers are slowed (each page is a server request with a daily limit); search engines never are
  assert.match(t, /^User-agent: AhrefsBot$/m);
  assert.match(t, /^Crawl-delay: 10$/m);
  assert.ok(!/googlebot|bingbot/i.test(t));
});

test('the sitemap lists the fixed pages and every announced launch, and nothing else', async () => {
  addLaunch(db, { slug: 'zeta-tool', name: 'Zeta Tool', launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'alpha-tool', name: 'Alpha Tool', launch_date: '2026-11-23' });
  // changed 2026-11-14: launch pages are listed from the lineup announcement (Wednesday, Nov 18), not before
  const before = await (await sitemapResponse({ env, now: Date.parse('2026-11-18T05:00:00Z') })).text();
  assert.ok(!before.includes('/launch/'), 'not listed before the lineup is announced');
  const res = await sitemapResponse({ env, now: Date.parse('2026-11-18T07:00:00Z') });
  assert.match(res.headers.get('content-type'), /application\/xml/);
  const xml = await res.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.ok(locs.includes('https://www.openorbia.com/makers/'));
  assert.deepEqual(locs, [...STATIC_PATHS, ...CATEGORY_PATHS, ...COLLECTION_PATHS, ...COMPARE_PATHS, ...ALTERNATIVE_PATHS, ...BEST_PATHS, ...FINDER_PATHS, ...DIRECTORY_PATHS, ...reportPaths(), ...reportMonths().map(monthPath), ...TOOL_PATHS, '/launch/alpha-tool/', '/launch/zeta-tool/'].map(p => `https://www.openorbia.com${p}`));
  assert.ok(!xml.includes('404'));
});

test('the sitemap still lists the fixed pages when the database is unavailable', async () => {
  const now = Date.now();   // maker profiles with 2+ launches join the sitemap as lineups are announced
  const xml = await (await sitemapResponse({ env: {}, now })).text();
  assert.equal([...xml.matchAll(/<loc>/g)].length, STATIC_PATHS.length + CATEGORY_PATHS.length + COLLECTION_PATHS.length + COMPARE_PATHS.length + ALTERNATIVE_PATHS.length + BEST_PATHS.length + FINDER_PATHS.length + DIRECTORY_PATHS.length + reportPaths().length + reportMonths().length + TOOL_PATHS.length + makerList(now).filter(m => m.count >= 2).length);
  assert.equal(sitemapXml(['a&b']).includes('a%26b'), true);
});

// ---- titles, descriptions and canonicals ----

const meta = (html, re) => (html.match(re) || [])[1];
const pages = async () => {
  addLaunch(db, { slug: 't', name: 'Tool T', launch_date: '2026-11-23' });
  const get = path => new Request(`https://www.openorbia.com${path}`);
  const launch = await (await launchResponse({ request: get('/launch/t/'), env, params: { slug: 't' }, now: AFTER })).text();
  const board = await (await leaderboardResponse({ request: get('/launches/'), env, now: AFTER })).text();
  const file = f => readFileSync(new URL(f, root), 'utf8');
  return { '/': file('public/index.html'), '/tools/': renderToolsPage(), '/launches/': board, '/launch/t/': launch, '/makers/': renderMakers(), '/how-we-check/': renderHowWeCheck(), '/tool/meetily/': renderTool(toolBySlug('meetily')) };
};

test('every indexable page has its own title, description and a canonical URL for itself', async () => {
  const all = await pages();
  const titles = new Set(), descs = new Set();
  for (const [path, html] of Object.entries(all)) {
    const title = meta(html, /<title>([^<]+)<\/title>/), desc = meta(html, /<meta name="description" content="([^"]+)"/);
    assert.ok(title && desc, `${path}: title and description`);
    assert.equal(meta(html, /<link rel="canonical" href="([^"]+)"/), `https://www.openorbia.com${path}`, `${path}: canonical`);
    assert.ok(!titles.has(title), `${path}: duplicate title`); titles.add(title);
    assert.ok(!descs.has(desc), `${path}: duplicate description`); descs.add(desc);
    assert.ok(!/noindex/.test(html), `${path}: indexable`);
  }
});

test('the 404 page is not indexed', () => {
  assert.match(readFileSync(new URL('public/404.html', root), 'utf8'), /<meta name="robots" content="noindex">/);
  assert.match(renderNotFound(), /noindex/);
});

test('compare, alternatives, category and collection pages get a lastmod from their newest checked tool, and only a real one', () => {
  const xml = sitemapXml();
  const lm = p => { const tag = '<loc>https://www.openorbia.com' + p + '</loc>', at = xml.indexOf(tag) + tag.length; return xml.slice(at).startsWith('<lastmod>') ? xml.slice(at + 9, at + 19) : undefined; };
  const c = COMPARE_PATHS[0];
  const slugs = c.replace(/^\/compare\/|\/$/g, '').split('-vs-');
  const dates = slugs.map(s => toolBySlug(s)).map(t => t.facts.lastChecked).filter(Boolean).sort();
  assert.equal(lm(c), dates.pop(), 'compare page = newest lastChecked of its tools');
  // pages with no date of their own stay without one
  assert.equal(lm('/about/'), undefined);
});

test('every compare page carries FAQPage JSON-LD built from the tools\' own checked facts', async () => {
  const { COMPARISONS, renderCompare } = await import('../lib/compare.js');
  for (const c of COMPARISONS) {
    const html = renderCompare(c);
    assert.match(html, /"@type":"FAQPage"/, c.slug);
    assert.match(html, /<meta name="twitter:title" /, c.slug);
    assert.match(html, /<meta property="og:image:alt" /, c.slug);
  }
});

// SEO audit 2026-12-28: a launch page is not indexed before its week's lineup is announced, the moment the sitemap lists it
test('a launch page is noindex until its lineup is announced (the Wednesday before launch day), then indexable', async () => {
  const { renderLaunch } = await import('../lib/pages.js');
  const { lineupAnnouncedAt } = await import('../lib/time.js');
  const launch = { slug: 'future-tool', name: 'Future Tool', tagline: 'Tag', description: 'Desc', category: 'job', launch_week: 9, launch_date: '2027-01-18', maker_name: 'M', maker_links: [], license: 'MIT', screenshots: [] };
  const at = lineupAnnouncedAt(launch.launch_date);
  assert.ok(renderLaunch({ launch, now: at - 60000 }).includes('<meta name="robots" content="noindex">'));
  assert.ok(!renderLaunch({ launch, now: at + 60000 }).includes('<meta name="robots" content="noindex">'));
});
