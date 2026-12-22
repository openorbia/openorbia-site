// /stats/ (lib/stats.js): every number counted from the data at request time, totals only, and nothing guessed
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectStats, statsResponse, renderStats } from '../lib/stats.js';
import { launchOpensAt } from '../lib/time.js';
import { TOOLS } from '../public/assets/tools.js';
import { SLASH_PAGES, canonicalRedirect } from '../lib/security-headers.js';
import { sitemapXml } from '../lib/seo.js';
import { readFileSync } from 'node:fs';
import { createDb, addLaunch } from './helpers/d1.js';
import { footerHtml } from '../lib/footer.js';

function seeded() {
  const db = createDb();
  addLaunch(db, { slug: 'a', name: 'A', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'b', name: 'B', launch_week: 1, launch_date: '2026-11-23' });
  addLaunch(db, { slug: 'c', name: 'C', launch_week: 2, launch_date: '2026-11-30' });   // not started yet in most checks
  for (const [slug, n] of [['a', 3], ['b', 1], ['c', 2]]) for (let i = 0; i < n; i++) db.sql(`INSERT INTO votes (launch_slug, voter_hash, created_at) VALUES ('${slug}', 'v${slug}${i}', 'x')`);
  db.sql("INSERT INTO clicks (slug, day, count) VALUES ('ollama', '2026-11-10', 4), ('jan', '2026-11-12', 6), ('ollama', '2026-11-20', 5)");
  return db;
}

test('counted from the data: only weeks that have opened, their launches and upvotes, and all visits sent', async () => {
  const db = seeded();
  assert.deepEqual(await collectStats(db, launchOpensAt('2026-11-23') - 1), { weeks: 0, launches: 0, upvotes: 0, clicks: 15, clicksSince: '2026-11-10', mcpCalls: 0, mcpSince: null });
  assert.deepEqual(await collectStats(db, launchOpensAt('2026-11-23')), { weeks: 1, launches: 2, upvotes: 4, clicks: 15, clicksSince: '2026-11-10', mcpCalls: 0, mcpSince: null });
  assert.deepEqual(await collectStats(db, launchOpensAt('2026-11-30')), { weeks: 2, launches: 3, upvotes: 6, clicks: 15, clicksSince: '2026-11-10', mcpCalls: 0, mcpSince: null });
  assert.deepEqual(await collectStats(createDb(), Date.now()), { weeks: 0, launches: 0, upvotes: 0, clicks: 0, clicksSince: null, mcpCalls: 0, mcpSince: null });
});

test('the page shows those numbers, the tool count from the Launch List, no paid rankings, and says what it does not count', async () => {
  const now = launchOpensAt('2026-11-23') + 1000;
  const html = await (await statsResponse({ env: { DB: seeded() }, now })).text();
  for (const s of ['<b class="stat-n">1</b>', '<b class="stat-n">2</b>', '<b class="stat-n">4</b>', '<b class="stat-n">15</b>', `<b class="stat-n">${TOOLS.length}</b>`, '<b class="stat-n">0</b>']) {
    assert.ok(html.includes(s), s);
  }
  assert.ok(html.includes('Since Tuesday, Nov 10, 2026'));
  assert.ok(html.includes('<b>Visitors:</b> Not counted on this page.') && html.includes('Cloudflare Web Analytics'));
  assert.ok(!/ollama|jan\b/i.test(html.slice(html.indexOf('<main'), html.indexOf('</main>'))), 'no per-tool click counts');
  assert.ok(html.includes('<link rel="canonical" href="https://www.openorbia.com/stats/">'));
});

test('if the database cannot be read, the page still loads, says so, and is not cached', async () => {
  const broken = { prepare() { throw new Error('down'); } };
  for (const env of [{}, { DB: broken }]) {
    const res = await statsResponse({ env, now: Date.now() });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const html = await res.text();
    assert.ok(html.includes('Unavailable right now') && html.includes('<b class="stat-n">0</b>'));
  }
  assert.ok(!renderStats(null, Date.now()).includes('NaN'));
});

test('routing: trailing-slash redirect, in the sitemap and the footer, and no number typed into the page code', () => {
  assert.ok(SLASH_PAGES.test('/stats'));
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/stats')).headers.get('location'), '/stats/');
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/stats/</loc>'));
  assert.ok(footerHtml(2026).includes('<a href="/stats/">Open stats</a>'));
  const src = readFileSync(new URL('../lib/stats.js', import.meta.url), 'utf8');
  assert.ok(!/stat-n">\d/.test(src), 'every shown number comes from a variable');
});

test('MCP lookups: counted from mcp_calls once the table exists, "Not counted" before', async () => {
  const db = createDb();
  db.sql("INSERT INTO mcp_calls (tool, day, count) VALUES ('get_tool', '2026-11-29', 3), ('search_free_tools', '2026-11-30', 4)");
  const s = await collectStats(db, Date.now());
  assert.equal(s.mcpCalls, 7);
  assert.equal(s.mcpSince, '2026-11-29');
  assert.ok(renderStats(s, Date.now()).includes('<dt>Lookups by AI assistants</dt><dd><b class="stat-n">7</b>'));
  const before = { weeks: 0, launches: 0, upvotes: 0, clicks: 0, clicksSince: null, mcpCalls: null, mcpSince: null };
  assert.ok(renderStats(before, Date.now()).includes('<dt>Lookups by AI assistants</dt><dd><b class="stat-n">Not counted</b>'));
  const old = createDb();
  old.sql('DROP TABLE mcp_calls');
  assert.equal((await collectStats(old, Date.now())).mcpCalls, null, 'a database not migrated yet still loads the page');
});
