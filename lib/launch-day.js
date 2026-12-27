// The launch-day email: when a Launch Week opens (on Monday, at the time lib/voting-window.js words), the launch inbox gets one email listing every tool that
// went live, with its launch page and its maker kit, so the founder can share them and cheer the makers on. Built here, sent by
// scripts/launch-day-email.mjs from the "Launch day email" workflow (.github/workflows/launch-day-email.yml) through Brevo.

import { launchOpensAt, launchClosesAt, dayLabelLong } from './time.js';
import { opensText, closesPhrase } from './voting-window.js';

const SITE = 'https://www.openorbia.com';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// The Launch Week open at `now` (opensAt <= now < closesAt) and its real launches (never samples), or null when no week is open
export function liveWeek(launches, now = Date.now()) {
  const real = (launches || []).filter(l => l && !l.sample && l.slug && l.launch_date);
  const date = [...new Set(real.map(l => l.launch_date))].find(d => launchOpensAt(d) <= now && now < launchClosesAt(d));
  if (!date) return null;
  const list = real.filter(l => l.launch_date === date).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return { date, week: list[0] && list[0].launch_week, launches: list };
}

// -> { subject, text, html } for the week open at `now`, or null when no week is open (nothing to send)
export function launchDayEmail(launches, now = Date.now()) {
  const live = liveWeek(launches, now);
  if (!live || !live.launches.length) return null;
  const n = live.launches.length;
  const day = dayLabelLong(launchOpensAt(live.date));
  const subject = `Launch Week ${live.week} is live: ${n} tool${n === 1 ? '' : 's'} launched ${day.replace(/, \d{4}$/, '')}`;
  const lead = `Launch Week ${live.week} opened at ${opensText(live.date)} on ${day}. Voting closes ${closesPhrase(live.date)}. These ${n} tool${n === 1 ? ' is' : 's are'} live:`;
  const rows = live.launches.map(l => ({ name: l.name, tagline: l.tagline, maker: l.maker_name, page: `${SITE}/launch/${l.slug}/`, kit: `${SITE}/launch/${l.slug}/kit/` }));
  const text = `${lead}\n\n${rows.map(r => `${r.name}: ${r.tagline}\n  by ${r.maker}\n  ${r.page}\n  Maker kit: ${r.kit}`).join('\n\n')}\n\nThe leaderboard: ${SITE}/launches/\n`;
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;color:#0f1423;line-height:1.5">` +
    `<p>${esc(lead)}</p><ol style="padding-left:20px">` +
    rows.map(r => `<li style="margin:0 0 12px"><a href="${esc(r.page)}" style="font-weight:700;color:#3b5bff">${esc(r.name)}</a>: ${esc(r.tagline)}<br>` +
      `<span style="color:#5b6478">by ${esc(r.maker)} · <a href="${esc(r.kit)}" style="color:#5b6478">maker kit</a></span></li>`).join('') +
    `</ol><p><a href="${SITE}/launches/" style="color:#3b5bff">See the leaderboard</a></p></div>`;
  return { subject, text, html, count: n, week: live.week, date: live.date };
}
