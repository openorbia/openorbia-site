// A review sheet for the founder: every new /submit/ row with its draft docs-check beside it, ordered by what needs a decision.
//
//   node ops/scripts/submissions-review.mjs [--input rows.json] [--limit 5] [--out sheet.md]
//
// The rows come from the live database through the founder's own `wrangler` login (read-only SELECT of status = 'new', without the maker's
// name or email, which stay in the database), or from --input, a saved copy of that command's JSON output. Each link goes through
// lib/docs-check.js. The sheet is a draft to verify: it changes no row, writes nothing to the listing, and sends nothing.

import { draftCheck, renderDraft } from './docs-check.js';

export const COLUMNS = 'id, tool_name, url, license, free_kind, card_required, paid_level, free_tier, created_at';
export const NEW_SQL = (limit = 5) => `SELECT ${COLUMNS} FROM submissions WHERE status = 'new' ORDER BY id LIMIT ${Math.max(1, Math.min(5, Number(limit) || 5))}`;

// `wrangler d1 execute --json` prints [{ results: [...], success, meta }]; a saved bare array of rows also works
export function parseRows(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('The rows are not JSON.'); }
  const rows = Array.isArray(data) && data[0] && Array.isArray(data[0].results) ? data.flatMap(d => d.results) : Array.isArray(data) ? data : [];
  return rows.filter(r => r && typeof r === 'object' && typeof r.url === 'string').map(r => ({
    id: Number(r.id) || 0, tool_name: String(r.tool_name || '').slice(0, 80), url: r.url.trim(), license: String(r.license || ''),
    free_kind: String(r.free_kind || ''), card_required: String(r.card_required || ''), paid_level: String(r.paid_level || ''), created_at: String(r.created_at || ''),
  }));
}

// one row -> { row, draft?, error?, listed: [where] }
export async function reviewRow(row, { check = draftCheck, listedIn = () => [] } = {}) {
  const item = { row, listed: listedIn(row) };
  try {
    item.draft = await check(row.url, { maker: { free_kind: row.free_kind, card_required: row.card_required, paid_level: row.paid_level, license: row.license } });
  } catch (e) { item.error = String(e && e.message || e).slice(0, 200); }
  return item;
}

// how much needs the founder's attention: lower is calmer
export function verdictOf(item) {
  if (item.listed.length) return { rank: 0, label: 'Already listed or launching' };
  if (item.error) return { rank: 1, label: 'Could not read its pages' };
  const flags = item.draft.flags.length;
  const missing = item.draft.facts.filter(f => f.status === 'UNCONFIRMED').length;
  if (flags) return { rank: 2, label: `Check first: ${flags} flag${flags > 1 ? 's' : ''}` };
  if (missing > 4) return { rank: 3, label: `Thin evidence: ${missing} facts unconfirmed` };
  return { rank: 4, label: `Ready to read: ${missing} unconfirmed` };
}

export function renderSheet(items, today = new Date().toISOString().slice(0, 10)) {
  const scored = items.map(i => ({ ...i, v: verdictOf(i) })).sort((a, b) => a.v.rank - b.v.rank || a.row.id - b.row.id);
  const head = [
    `# New submissions: review sheet, ${today}`, '',
    `**DRAFT.** ${items.length} new submission${items.length === 1 ? '' : 's'}, each read by keyword from the tool's own pages. Nothing here is checked or approved, no row was changed and nothing was sent. Verify every fact against the official docs before a tool is listed.`, '',
    '## Needs your decision, most urgent first', '',
  ];
  const lines = scored.map(i => {
    const extra = i.listed.length ? ` (${i.listed.join('; ')})` : i.error ? ` (${i.error})` : i.draft.flags.length ? `\n  - ${i.draft.flags.join('\n  - ')}` : '';
    return `- **#${i.row.id} ${i.row.tool_name || 'unnamed'}**: ${i.v.label} — ${i.row.url}${extra}`;
  });
  const bodies = scored.filter(i => i.draft).map(i => `\n---\n\n## #${i.row.id} ${i.row.tool_name || ''}\n\n${renderDraft(i.draft)}`);
  return [...head, ...(lines.length ? lines : ['Nothing new to review.']), ...bodies, ''].join('\n');
}
