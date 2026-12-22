// /stats/: how OpenOrbia is doing, in public. Every number is counted from the database or the Launch List at request time, never
// typed in: launch weeks that have started, launches in them, upvotes, and visits sent to tools through /go/ (the clicks table holds
// only a count per tool per day). Totals only: no per-tool click counts, no visitor data, no subscriber count. What this page cannot
// count (visits, which only Cloudflare Web Analytics sees) is said plainly instead of guessed.

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { launchOpensAt, dayLabelLong } from './time.js';
import { TOOLS } from '../public/assets/tools.js';

const NOT_COUNTED = 'Not counted';

// -> { weeks, launches, upvotes, clicks, clicksSince } from the database, counting only launch weeks that have opened
export async function collectStats(db, now) {
  const weeks = (await db.prepare('SELECT launch_week AS week, MIN(launch_date) AS launch_date, COUNT(*) AS n FROM launches GROUP BY launch_week').all()).results
    .filter(w => launchOpensAt(w.launch_date) <= now);
  const started = new Set(weeks.map(w => w.week));
  const upvotes = (await db.prepare('SELECT l.launch_week AS week, COUNT(v.launch_slug) AS n FROM votes v JOIN launches l ON l.slug = v.launch_slug GROUP BY l.launch_week').all()).results
    .filter(r => started.has(r.week)).reduce((s, r) => s + r.n, 0);
  const clicks = await db.prepare('SELECT COALESCE(SUM(count), 0) AS n, MIN(day) AS since FROM clicks').first();
  // MCP lookups: null (not counted yet) until the mcp_calls table exists
  let mcp = null;
  try { mcp = await db.prepare('SELECT COALESCE(SUM(count), 0) AS n, MIN(day) AS since FROM mcp_calls').first(); } catch { mcp = null; }
  return { weeks: weeks.length, launches: weeks.reduce((s, w) => s + w.n, 0), upvotes, clicks: clicks?.n || 0, clicksSince: clicks?.since || null, mcpCalls: mcp ? mcp.n || 0 : null, mcpSince: mcp?.since || null };
}

export function renderStats(stats, now) {
  const row = (label, value, note) => `<div><dt>${esc(label)}</dt><dd><b class="stat-n">${esc(value)}</b>${note ? `<span class="stat-note">${esc(note)}</span>` : ''}</dd></div>`;
  const since = stats?.clicksSince ? `Since ${dayLabelLong(Date.parse(`${stats.clicksSince}T12:00:00Z`))}, through the links on tool pages` : 'Through the links on tool pages';
  const live = stats ? [
    row('Launch Weeks run', number(stats.weeks), 'Weeks whose voting has opened'),
    row('Launches', number(stats.launches), 'Free AI tools launched in those weeks'),
    row('Upvotes', number(stats.upvotes), 'One per visitor per launch'),
    row('Visits sent to tools', number(stats.clicks), since),
    stats.mcpCalls === null || stats.mcpCalls === undefined
      ? row('Lookups by AI assistants', NOT_COUNTED, 'Through the MCP server at /mcp; counting starts soon')
      : row('Lookups by AI assistants', number(stats.mcpCalls), stats.mcpSince ? `Through the MCP server at /mcp, since ${dayLabelLong(Date.parse(`${stats.mcpSince}T12:00:00Z`))}` : 'Through the MCP server at /mcp'),
  ].join('') : row('Launches, upvotes and visits', 'Unavailable right now', 'The database could not be read. Try again in a minute.');
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Open stats</span>
  <h1>How OpenOrbia is <em>doing</em></h1>
  <p>The numbers behind the site, counted live from our own data every time this page loads. Nothing here is typed in by hand.</p>
</section>
<section class="about stats" aria-labelledby="stats-h">
  <h2 id="stats-h">The numbers</h2>
  <dl class="facts stat-grid">
    ${live}
    ${row('Tools listed', number(TOOLS.length), 'Each checked against its official docs')}
    ${row('Rankings bought', '0', 'Zero pay-to-play rankings. Every tool must pass our free-tier verification before it can ever be listed or featured. No affiliate links.')}
  </dl>
  ${stats ? '<p class="tool-note">Upvotes and visits measure different things: an upvote is a click on a launch page, while a visit is counted only when someone follows a tool’s own link from its OpenOrbia tool page, and only since the date shown. So the numbers are not meant to match. </p>' : ''}
</section>
<section class="about cat-more" aria-labelledby="not-h">
  <h2 id="not-h">What we don't count here</h2>
  <ul>
    <li><b>Visitors:</b> ${NOT_COUNTED} on this page. Our database stores no visitor data. Cloudflare Web Analytics counts page visits when it is turned on (see <a href="/privacy/">Privacy</a>), but those numbers are not in our data, so this page can't count them live.</li>
    <li><b>Clicks per tool:</b> kept as totals only, so no maker's traffic is shown without asking.</li>
    <li><b>Subscribers:</b> not shown. Email addresses stay private.</li>
  </ul>
  <p class="tool-note">Updated ${esc(dayLabelLong(now))}. <a href="/how-voting-works/">How voting works</a> · <a href="/how-we-check/">How we check tools</a> · <a href="/privacy/">Privacy</a></p>
</section>`;
  return layout({
    title: 'Open stats: how OpenOrbia is doing | OpenOrbia',
    description: 'OpenOrbia in numbers, counted live: Launch Weeks, launches, upvotes, visits sent to tools, and no paid rankings.',
    path: '/stats/',
    body,
  });
}

export async function statsResponse({ env, now = Date.now() }) {
  let stats = null;
  if (env?.DB) { try { stats = await collectStats(env.DB, now); } catch { stats = null; } }
  return new Response(renderStats(stats, now), {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': stats ? 'public, max-age=300' : 'no-store' },
  });
}
