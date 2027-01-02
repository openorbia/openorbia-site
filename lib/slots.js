// Launch slots: a maker picks the Launch Week their tool launches in, from the weeks that still have room, then follows it on a private
// status page (lib/submit-status.js). The founder's choices (2026-12-25; 12 a week since 2026-12-31): free slots each week, every upcoming week with room can be
// picked, and a maker who adds the OpenOrbia badge is reviewed first. A slot is never sold: launching stays free, and a tool still goes
// live only after its facts are checked against its official docs.
//
// A week's taken slots = launches already in data/launches.json for that Monday + submissions that booked it and are still in play
// (not declined, and not yet launched: a launched tool is in data/launches.json, so it is counted there once; a booking whose tool is
// already in that week's lineup is matched by link or name and not counted again, see inLineup).

import data from '../data/launches.json' with { type: 'json' };
import { nextOpenLaunchDate } from './makers.js';

// Smaller weeks (the founder's choice, 2026-12-31, "Yes do"): at most 12 tools a week, so each launch gets attention, and the week is
// mostly makers who signed up. Was 25 (2026-12-25).
export const SLOTS_PER_WEEK = 12;
// Editor's picks: tools the OpenOrbia team chose, whose makers did not submit them (marked "pick": true in data/launches.json). At most
// MAX_PICKS a week. They fill the room makers leave and never take a maker's slot: when makers book a week, the newest picks there move
// to the next week with room (in the lineup pull request), so makers + picks stay within SLOTS_PER_WEEK.
export const MAX_PICKS = 8;
// Ready makers pick first (the founder's choice, 2026-12-30): the last READY_RESERVED slots of a week can be booked only with an assets
// link (a folder with the logo and screenshots) in the submission, so the busiest weeks go to the best-prepared launches. Never sold.
export const READY_RESERVED = 3;
export const WEEKS_SHOWN = 12;
export const FIRST_WEEK_DATE = '2026-11-23';   // Launch Week 1
const DAY = 86400000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// The statuses a submission moves through, in order, with what the maker sees. needs_changes and declined sit beside the line.
export const STATUSES = {
  new: { label: 'In review', note: 'We have your tool and will check it soon. Makers who added the OpenOrbia badge are reviewed first.' },
  checking: { label: 'Fact-check', note: 'We are checking your free plan, license, card, setup and data against your official docs.' },
  confirmed: { label: 'Confirmed', note: 'Your tool passed the check and your slot is confirmed. Send your logo and screenshots before the asset deadline.' },
  launched: { label: 'Live', note: 'Your launch page is up.' },
  needs_changes: { label: 'Needs changes', note: 'We need something from you before we can confirm your slot. See the note below, and reply to our email.' },
  declined: { label: 'Not listed', note: 'This tool does not meet the listing rules right now. See the note below. You can submit again once it does.' },
};
export const TIMELINE = ['new', 'checking', 'confirmed', 'launched'];
const HOLDS_SLOT = ['new', 'checking', 'confirmed', 'needs_changes'];

const iso = t => new Date(t).toISOString().slice(0, 10);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "Jan 18 – 24", or "Jan 25 – Feb 1" across a month (the dates are calendar days, so no time zone is involved)
export function weekRange(date) {
  const [, m1, d1] = date.split('-').map(Number);
  const [, m2, d2] = addDays(date, 6).split('-').map(Number);
  return m1 === m2 ? `${MON[m1 - 1]} ${d1} – ${d2}` : `${MON[m1 - 1]} ${d1} – ${MON[m2 - 1]} ${d2}`;
}
const addDays = (date, n) => iso(Date.parse(`${date}T00:00:00Z`) + n * DAY);

export const weekNumber = date => (DATE_RE.test(date) ? Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${FIRST_WEEK_DATE}T00:00:00Z`)) / (7 * DAY)) + 1 : 0);

// Launches already scheduled in the repository, per Monday. Editor's picks are left out: they give way to makers (see MAX_PICKS).
export function lineupCounts(launches = data.launches) {
  const out = {};
  for (const l of launches || []) if (l && !l.pick && DATE_RE.test(l.launch_date)) out[l.launch_date] = (out[l.launch_date] || 0) + 1;
  return out;
}

// A tool's identity for matching a booking to a launch: its link without scheme, www, trailing slash or case, and its name in lower case.
const linkKey = u => String(u || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
const nameKey = n => String(n || '').trim().toLowerCase();
// Is this booking's tool already in the lineup for the week it booked? Then data/launches.json counts it, and the booking must not count
// it again (before 2027-01-02 the founder had to mark each such booking "Live" in the admin by hand, or it held two slots).
export function inLineup(row, launches = data.launches) {
  const link = linkKey(row && row.url), name = nameKey(row && row.tool_name);
  return (launches || []).some(l => l && !l.pick && l.launch_date === (row && row.week_date)
    && ((link && (linkKey(l.repo_url) === link || linkKey(l.website_url) === link)) || (name && nameKey(l.name) === name)));
}

// Booked submissions still holding a slot, per Monday, leaving out those already in the lineup (counted there once).
// {} when the database has no week_date column yet (migration not run).
export async function bookedCounts(db, launches = data.launches) {
  if (!db) return {};
  try {
    const { results } = await db.prepare(`SELECT week_date, url, tool_name FROM submissions WHERE week_date <> '' AND status IN (${HOLDS_SLOT.map(() => '?').join(', ')})`)
      .bind(...HOLDS_SLOT).all();
    const out = {};
    for (const r of results || []) if (!inLineup(r, launches)) out[r.week_date] = (out[r.week_date] || 0) + 1;
    return out;
  } catch { return {}; }
}

// The weeks a maker can pick: from the next week whose asset deadline has not passed, WEEKS_SHOWN Mondays in a row.
// -> [{ date, week, label, taken, left, openLeft, full }]: left counts every free slot, openLeft the ones anyone can book
export function weekSlots({ now = Date.now(), booked = {}, lineup = lineupCounts(), perWeek = SLOTS_PER_WEEK, weeks = WEEKS_SHOWN } = {}) {
  const first = nextOpenLaunchDate(now);
  if (!first) return [];
  return Array.from({ length: weeks }, (_, i) => {
    const date = addDays(first, 7 * i);
    const taken = (lineup[date] || 0) + (booked[date] || 0);
    const left = Math.max(0, perWeek - taken);
    const openLeft = Math.max(0, perWeek - READY_RESERVED - taken);
    return { date, week: weekNumber(date), label: weekRange(date), taken, left, openLeft, full: left === 0 };
  });
}

// Is this week one the maker may book right now? -> the slot, or null
// `ready`: the submission came with an assets link, so it may take the reserved slots too
export const openSlot = (slots, date, ready = false) => slots.find(s => s.date === date && (ready ? s.left > 0 : s.openLeft > 0)) || null;
export const readyOnly = s => !s.full && s.openLeft === 0;
