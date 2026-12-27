// The check record on every tool page: where the tool's Free facts stand today, when they are next due a full re-check, and the
// tool's own history of changes. Added 2026-12-01 (an outside review asked for a visible verification record and pricing history).
//
// Nothing here is typed in. The status and dates come from the tool's Free facts (lastChecked, cardRequired); the history comes
// from data/free-ai-index.json, which scripts/build-index.mjs builds from the git history of public/assets/tools.js. So a tool's
// record changes only when its listing does.
//
// The words stay honest about what a check is: "checked against the official docs", never "tested" (testedBy is separate), and a
// fact we could not confirm stays "not confirmed": it is never read as paid.

import { esc } from './html.js';
import { formatChecked } from '../public/assets/facts.js';
import { RECHECK_DAYS, TRACKED } from './free-ai-index-data.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 864e5;
const at = date => Date.parse(`${date}T12:00:00Z`);
const isoPlus = (date, days) => new Date(at(date) + days * DAY).toISOString().slice(0, 10);
// The facts that decide what a tool costs to use: a change to one of these within RECENT_DAYS is flagged at the top of the record
export const PRICE_FIELDS = ['freeTier', 'cardRequired', 'paidDeps', 'license'];
export const RECENT_DAYS = 30;

const shown = (field, v) => {
  if (v === null || v === undefined || v === '') return 'not stated';
  if (field === 'paidDeps') return { none: 'none', optional: 'optional', required: 'required' }[v] || String(v);
  return String(v);
};

// The tool's own changes, newest first: when it joined the Launch List, and each Free fact that changed (from -> to).
// The first version of the index (Oct 30, 2026) is where the record starts, so tools in it are "on the list when this record starts".
export function toolHistory(slug, history = HISTORY) {
  const entries = history.entries || [];
  const byVersion = [];
  entries.forEach((e, i) => {
    const out = [];
    if ((e.added || []).some(a => a.slug === slug)) out.push({ date: e.date, kind: 'added', text: i === 0 ? 'Listed when this record starts' : 'Added to the list' });
    if ((e.removed || []).some(a => a.slug === slug)) out.push({ date: e.date, kind: 'removed', text: 'Removed from the list' });
    for (const c of (e.changed || []).filter(c => c.slug === slug)) {
      for (const f of c.fields) out.push({ date: e.date, kind: 'changed', field: f.field, text: `${TRACKED[f.field] || f.field} changed from “${shown(f.field, f.from)}” to “${shown(f.field, f.to)}”` });
    }
    byVersion.push(out);
  });
  return byVersion.reverse().flat();   // newest version first; within a version, the order the change log uses
}

// -> { status, tone: 'ok' | 'due' | 'partial', checked, nextReview, overdue, recentChange }
export function toolRecord(tool, now = Date.now(), history = HISTORY) {
  const f = tool.facts || {};
  const dated = ISO.test(f.lastChecked || '');
  const nextReview = dated ? isoPlus(f.lastChecked, RECHECK_DAYS) : null;
  const overdue = !dated || now > at(nextReview);
  const cardOpen = !['yes', 'no'].includes(f.cardRequired);
  const recentChange = toolHistory(tool.slug, history).find(h => h.kind === 'changed' && PRICE_FIELDS.includes(h.field) && now - at(h.date) <= RECENT_DAYS * DAY) || null;
  const status = overdue ? 'Re-check due' : cardOpen ? 'Checked; card requirement not confirmed' : 'Checked against the official docs';
  return { status, tone: overdue ? 'due' : cardOpen ? 'partial' : 'ok', checked: dated ? f.lastChecked : null, nextReview, overdue, recentChange };
}

const date = iso => esc(formatChecked(iso));

export function recordSection(tool, now = Date.now(), history = HISTORY) {
  const r = toolRecord(tool, now, history);
  const events = toolHistory(tool.slug, history);
  const item = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  return `<section class="about launch-strip tool-record" aria-labelledby="rec-h" data-tone="${r.tone}"><h2 id="rec-h">Check record</h2>
  <dl class="bl">${item('Status', esc(r.status))}${item('Free facts checked', r.checked ? date(r.checked) : 'Not recorded')}${item(r.overdue ? 'Re-check was due' : 'Next full re-check', r.nextReview ? `by ${date(r.nextReview)}` : 'As soon as possible')}</dl>
  ${r.recentChange ? `<p class="tool-note"><b>Changed in the last ${RECENT_DAYS} days:</b> ${esc(TRACKED[r.recentChange.field] || r.recentChange.field)}, on ${date(r.recentChange.date)}. The history below shows what changed.</p>` : ''}
  ${events.length ? `<h3>History</h3>
  <ul>${events.map(h => `<li><time datetime="${esc(h.date)}">${date(h.date)}</time>: ${esc(h.text)}</li>`).join('')}</ul>` : ''}
  <p class="tool-note">We check each tool's activity and license every month, and re-check all its Free facts against the official docs at least every 3 months. A fact we cannot confirm is shown as “Not confirmed”, never as paid. Every change is also in the <a href="/free-ai-index/changes/">Free AI Index change log</a>.</p>
  <p class="tool-note"><a href="/time-machine/${esc(tool.slug)}/">See this tool's facts through time</a> in the AI Time Machine.</p>
  <p class="tool-note"><a href="/feeds/changes-${esc(tool.slug)}.xml">Get alerts when this tool's listing changes</a>: a feed for any feed reader, no email needed.</p>
</section>`;
}
