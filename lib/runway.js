// Launch Week runway: how many upcoming weeks already have a lineup in data/launches.json. A week counts as filled when it has at
// least MIN_LAUNCHES real launches. Read by scripts/runway.mjs (the Monday workflow, .github/workflows/runway.yml).

export const MIN_LAUNCHES = 8;
export const WARN_WEEKS = 4;

const DAY = 864e5;
const mondayOnOrAfter = ms => { const d = new Date(ms); const add = (8 - d.getUTCDay()) % 7; return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add)).toISOString().slice(0, 10); };

// -> { weeks: [{ date, count }], filled, lastFilled, firstEmpty, warn }
export function runway(launches, now = Date.now()) {
  const counts = {};
  for (const l of launches) if (!l.sample && l.launch_date) counts[l.launch_date] = (counts[l.launch_date] || 0) + 1;
  const start = mondayOnOrAfter(now + DAY);   // the next Monday after today
  const weeks = [];
  for (let i = 0; i < 12; i++) { const date = new Date(Date.parse(`${start}T00:00:00Z`) + i * 7 * DAY).toISOString().slice(0, 10); weeks.push({ date, count: counts[date] || 0 }); }
  let filled = 0;
  for (const w of weeks) { if (w.count >= MIN_LAUNCHES) filled++; else break; }
  return { weeks, filled, lastFilled: filled ? weeks[filled - 1].date : null, firstEmpty: weeks[filled].date, warn: filled < WARN_WEEKS };
}

export function runwayIssue(r) {
  return `# Launch Week runway: ${r.filled} week${r.filled === 1 ? '' : 's'} left\n\n` +
    `Lineups are filled through ${r.lastFilled || 'no upcoming week'}. The first week without a full lineup (${MIN_LAUNCHES}+ launches) is **${r.firstEmpty}**.\n\n` +
    `| Week of | Launches |\n|---|---|\n${r.weeks.slice(0, 8).map(w => `| ${w.date} | ${w.count} |`).join('\n')}\n\n` +
    `Next step: ask Claude to "build the lineup for the week of ${r.firstEmpty}" (new submissions first, then checked open-source tools), and approve it. ` +
    `Makers need their assets 7 days before launch, so start at least two weeks ahead.\n`;
}
