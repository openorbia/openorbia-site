// Which tools' Free facts are due for their re-check against the official docs. The promise on /how-we-check/ (RECHECK_POLICY) is
// "at least every 3 months", RECHECK_DAYS from each tool's lastChecked date. The weekly "Recheck due" workflow
// (.github/workflows/recheck-due.yml, scripts/recheck-due.mjs) lists the tools that are overdue or come due within the next two
// weeks in one GitHub issue, so a re-check is never missed quietly. Read-only: it never changes a listing.

import { RECHECK_DAYS } from './free-ai-index-data.js';

export const WARN_DAYS = 14;
const DAY = 864e5;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const iso = ms => new Date(ms).toISOString().slice(0, 10);

// -> [{ slug, name, lastChecked, due, daysLeft }] for tools overdue or due within `within` days, most urgent first
export function dueList(tools, now = Date.now(), within = WARN_DAYS) {
  return tools
    .map(t => {
      const last = t.facts && t.facts.lastChecked;
      if (!ISO.test(last || '')) return { slug: t.slug, name: t.name, lastChecked: null, due: null, daysLeft: -Infinity };
      const dueAt = Date.parse(`${last}T12:00:00Z`) + RECHECK_DAYS * DAY;
      return { slug: t.slug, name: t.name, lastChecked: last, due: iso(dueAt), daysLeft: Math.floor((dueAt - now) / DAY) };
    })
    .filter(r => r.daysLeft <= within)
    .sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name));
}

export function dueReport(list, { date }) {
  const overdue = list.filter(r => r.daysLeft < 0), soon = list.filter(r => r.daysLeft >= 0);
  const row = r => `| [${r.name}](https://www.openorbia.com/tool/${r.slug}/) | ${r.lastChecked || 'no date'} | ${r.due || 'now'} |`;
  const table = rows => ['| Tool | Last checked | Re-check by |', '|---|---|---|', ...rows.map(row)].join('\n');
  return [
    `# Recheck due (${date})`,
    '',
    `Free facts are re-checked against each tool's official docs at least every ${RECHECK_DAYS} days (/how-we-check/). Update \`lastChecked\` in \`public/assets/tools.js\` and \`data/free-facts.json\` once a tool is re-checked.`,
    '',
    overdue.length ? `## Overdue (${overdue.length})\n\n${table(overdue)}\n` : '',
    soon.length ? `## Due in the next ${WARN_DAYS} days (${soon.length})\n\n${table(soon)}\n` : '',
  ].filter(s => s !== '').join('\n');
}

export const dueSummary = list => {
  const over = list.filter(r => r.daysLeft < 0).length;
  return `${over} overdue, ${list.length - over} due within ${WARN_DAYS} days`;
};
