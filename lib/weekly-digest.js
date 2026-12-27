// A draft of the weekly "what's new" email for the founder to read, edit and send by hand: the tools added and the Free facts that changed
// in the last 7 days, from the Free AI Index history (data/free-ai-index.json), so nothing is typed in. This only writes the draft: it
// sends nothing and changes nothing. Whoever sends it adds the unsubscribe link (every newsletter email carries one: CLAUDE.md).
//
//   node ops/scripts/weekly-digest.mjs [--days 7] [--out digest.md]

import { TRACKED } from './free-ai-index-data.js';

const DAY = 864e5;
const at = date => Date.parse(`${date}T00:00:00Z`);
const SITE = 'https://www.openorbia.com';
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };

// entries: data/free-ai-index.json "entries" (oldest first); now: ms -> { added, changed, from, to }
export function digestData(entries, { now = Date.now(), days = 7 } = {}) {
  const recent = entries.filter(e => now - at(e.date) <= days * DAY && at(e.date) <= now + DAY);
  const added = recent.flatMap(e => (e.added || []).map(t => ({ ...t, date: e.date })));
  const changed = recent.flatMap(e => (e.changed || []).map(c => ({ slug: c.slug, name: c.name, date: e.date, fields: c.fields })));
  return { added, changed, from: recent.length ? recent[0].date : '', to: recent.length ? recent[recent.length - 1].date : '' };
}

export function renderDigest(d, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const lines = [
    `# Weekly digest draft, ${today}`, '',
    `**DRAFT.** Built from the Free AI Index history${d.from ? ` (${d.from} to ${d.to})` : ''}. Read it, edit it and send it yourself; add the unsubscribe link before sending. Nothing was sent.`, '',
  ];
  if (!d.added.length && !d.changed.length) return [...lines, 'Nothing was added or changed in this period: there is no digest to send.', ''].join('\n');
  if (d.added.length) {
    lines.push(`## ${d.added.length} new free tool${d.added.length === 1 ? '' : 's'}`, '');
    for (const t of d.added) lines.push(`- [${t.name}](${SITE}/tool/${t.slug}/)`);
    lines.push('');
  }
  if (d.changed.length) {
    lines.push('## What changed on tools already listed', '');
    for (const c of d.changed) {
      for (const f of c.fields) lines.push(`- [${c.name}](${SITE}/tool/${c.slug}/): ${TRACKED[f.field] || f.field} is now "${clip(f.to, 140)}" (was "${clip(f.from, 140)}")`);
    }
    lines.push('', 'A change here means our listing changed: it can be a correction or a re-check, not only something the maker changed.', '');
  }
  lines.push('## Launch Week', '', 'Add this week\'s launches by hand from /launches/: they come from the live database, so this draft does not list them.', '');
  // Real answers from readers are the cheapest trust signal (2026-12-27): every digest asks, linking to the tool pages' one-tap question
  lines.push('## Tried one of these?', '', `Tell us if it worked: every tool page has a one-tap "Did this work for you?" question, no account needed. Your answer shows up for the next person deciding (from 3 answers). Start with ${SITE}/tools/`, '');
  return lines.join('\n');
}
