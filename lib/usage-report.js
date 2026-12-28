// The weekly usage report and the daily free-plan check (scripts/usage-report.mjs, .github/workflows/usage-report.yml). Counts only:
// the issue it writes is public, so it holds no address, name, message or anything else about a person, only totals per tool or page.

export const FREE_PLAN_DAILY_REQUESTS = 100000;   // Cloudflare's free plan: Functions requests per day, reset at 00:00 UTC
export const WARN_SHARE = 0.7;

// the read-only SQL the report runs against openorbia-db (D1): totals only, never a row about a person
export const QUERIES = {
  clicks: "SELECT slug, SUM(count) AS n FROM clicks WHERE day >= ?1 GROUP BY slug ORDER BY n DESC LIMIT 15",
  clicksTotal: "SELECT COALESCE(SUM(count), 0) AS n FROM clicks WHERE day >= ?1",
  votes: "SELECT COUNT(*) AS n FROM votes WHERE created_at >= ?1",
  submissions: "SELECT COUNT(*) AS n FROM submissions WHERE created_at >= ?1",
  waitlist: "SELECT COUNT(*) AS n FROM waitlist WHERE created_at >= ?1",
  feedback: "SELECT COUNT(*) AS n FROM tool_feedback WHERE created_at >= ?1",
  mcp: "SELECT tool, SUM(count) AS n FROM mcp_calls WHERE day >= ?1 GROUP BY tool ORDER BY n DESC",
};

// [{ date, requests }] -> the free-plan state of the last full day
export function quotaState(days, limit = FREE_PLAN_DAILY_REQUESTS) {
  const sorted = [...days].filter(d => Number.isFinite(d.requests)).sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted.at(-1);
  if (!last) return null;
  const share = last.requests / limit;
  return { date: last.date, requests: last.requests, share, warn: share >= WARN_SHARE, over: share >= 1 };
}

const n = v => new Intl.NumberFormat('en-US').format(Number(v) || 0);
const pct = s => `${Math.round(s * 100)}%`;

export function quotaIssue(q) {
  return `# Free plan: ${q.over ? 'over' : 'near'} the daily limit\n\nOn ${q.date} (UTC) the site used **${n(q.requests)}** Functions requests, ${pct(q.share)} of the free plan's ${n(FREE_PLAN_DAILY_REQUESTS)} a day. ` +
    `Past the limit, every page that needs a Function shows the 404 page until the daily reset.\n\nWhat usually helps: check which pages were busiest in Cloudflare (Workers & Pages > openorbia > Metrics), make busy pages static, and slow down anything that polls.\n`;
}

// d = { since, days: [{date, requests}], clicks: [{slug, n}], clicksTotal, votes, submissions, waitlist, feedback, mcp: [{tool, n}], errors: [] }
export function weeklyReport(d, names = {}) {
  const q = quotaState(d.days || []);
  const lines = [`# Weekly usage, ${d.since} to today`, '', 'Counts only, from the site\'s own database and Cloudflare. Nothing about any person.', ''];
  lines.push('## At a glance', '', `| | Last 7 days |`, `|---|---|`,
    `| Tool links followed | ${n(d.clicksTotal)} |`, `| Upvotes | ${n(d.votes)} |`, `| Tools submitted | ${n(d.submissions)} |`,
    `| Waitlist sign-ups | ${n(d.waitlist)} |`, `| "Did this work?" answers | ${n(d.feedback)} |`, `| AI assistant (MCP) calls | ${n((d.mcp || []).reduce((s, r) => s + Number(r.n || 0), 0))} |`, '');
  if ((d.days || []).length) {
    const peak = [...d.days].sort((a, b) => b.requests - a.requests)[0];
    lines.push('## Free plan', '', `Busiest day: ${peak.date}, ${n(peak.requests)} Functions requests (${pct(peak.requests / FREE_PLAN_DAILY_REQUESTS)} of the daily limit).${q ? ` Last full day: ${n(q.requests)} (${pct(q.share)}).` : ''}`, '',
      ...d.days.map(x => `- ${x.date}: ${n(x.requests)}`), '');
  }
  if ((d.clicks || []).length) lines.push('## Most followed tools', '', ...d.clicks.map((r, i) => `${i + 1}. ${names[r.slug] || r.slug}: ${n(r.n)}`), '');
  if ((d.mcp || []).length) lines.push('## AI assistant calls by tool', '', ...d.mcp.map(r => `- \`${r.tool}\`: ${n(r.n)}`), '');
  lines.push('## What to do with this', '', '- Tools people follow most: candidates for a step-by-step guide or a hands-on test.', '- A page or feature nobody uses for a month: candidate for removal, to keep the site calm.', '');
  if ((d.errors || []).length) lines.push('## Could not be read', '', ...d.errors.map(e => `- ${e}`), '');
  return lines.join('\n');
}
