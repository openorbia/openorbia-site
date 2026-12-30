// Launch emails to makers who asked for them (the "Email me when my launch goes live..." box on /submit/, or the switch on their
// private status page, lib/submit-status.js). Two emails per launch: "live" once its Launch Week opens, "results" once voting closes.
// Nothing is sent by itself: the founder presses Send on the Launch Week board (#week), which sends each email at most once per
// maker (submissions.updates_sent) through Brevo. Every email says why it came and links the status page, where the maker stops them.

import { esc } from './html.js';
import { BREVO_URL, SENDER } from './email.js';
import { statusUrl } from './submit-status.js';
import { slugFor } from './launch-draft.js';
import { closesPhrase } from './voting-window.js';
import { CATEGORIES } from './launch-data.js';
import { makerHandle, profileUrl } from './maker-handle.js';

const SITE = 'https://www.openorbia.com';
export const KINDS = ['live', 'results'];
const sentList = s => String(s || '').split(',').filter(Boolean);
export const alreadySent = (row, kind) => sentList(row.updates_sent).includes(kind);

// The launch a submission became: the same slug as its tool name, or the same repository or website
export function matchLaunch(row, launches) {
  const url = String(row.url || '').replace(/\/+$/, '').toLowerCase();
  const slug = slugFor(row.tool_name);
  return launches.find(l => l.slug === slug)
    || launches.find(l => [l.repo_url, l.website_url].some(u => u && String(u).replace(/\/+$/, '').toLowerCase() === url)) || null;
}

// -> { subject, text, html }
// Both emails mention the badge in the maker kit as optional (2026-12-29): it never affects listing, review or votes, and the
// emails never ask for upvotes.
export function updateEmail(kind, { row, launch }) {
  const page = `${SITE}/launch/${launch.slug}/`, kit = `${page}kit/`, results = `${SITE}/launches/week-${launch.launch_week}/results/`;
  const hi = `Hi ${row.maker_name || 'there'},`;
  const lines = kind === 'live'
    ? [`${launch.name} is live in OpenOrbia's Launch Week ${launch.launch_week}.`, `Your launch page: ${page}`,
      `Your maker kit, with ready-to-post text: ${kit}`,
      `Optional: the kit also has an OpenOrbia badge for your website (the footer or home page works best) or your README. It shows your launch live and links to your launch page, so visitors can see where you launched.`, `Voting closes ${closesPhrase(launch.launch_date)}. Share it with people who would use it.`]
    : [`Voting for Launch Week ${launch.launch_week} has closed.`,
      `${launch.name} finished ${launch.rank ? `#${launch.rank}${launch.tied ? ' (tied)' : ''} in ${CATEGORIES[launch.category] || 'its category'}` : 'the week'} with ${launch.votes} upvote${launch.votes === 1 ? '' : 's'}.`,
      `The final results: ${results}`, `Your page stays up: ${page}`,
      `Optional: if you'd like to show where you launched, the badge in your maker kit now shows your final result: ${kit}`,
      ...(makerHandle(launch.maker_name || row.maker_name) ? [`All your OpenOrbia launches and results are on your maker profile: ${profileUrl(makerHandle(launch.maker_name || row.maker_name))}`] : [])];
  const why = `You get this because you asked for launch emails for ${launch.name}. Stop them on your status page: ${statusUrl(row.status_token)}`;
  const subject = kind === 'live' ? `${launch.name} is live on OpenOrbia` : `${launch.name}: Launch Week ${launch.launch_week} results`;
  const text = `${hi}\n\n${lines.join('\n\n')}\n\nThanks for launching with us!\nOpenOrbia\n\n-- \n${why}\n`;
  const link = s => esc(s).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" style="color:#3b5bff">$1</a>');
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;color:#0f1423;line-height:1.5">`
    + `<p>${esc(hi)}</p>${lines.map(l => `<p>${link(l)}</p>`).join('')}<p>Thanks for launching with us!<br>OpenOrbia</p>`
    + `<p style="color:#6b7280;font-size:13px">${link(why)}</p></div>`;
  return { subject, text, html };
}

// Who would get `kind` for the week starting `weekDate`: makers who asked, booked into that week, not sent yet, matched to a launch
// -> { ready: [{ row, launch }], unmatched: [tool names] }
export async function recipients(db, kind, weekDate, launches) {
  const { results } = await db.prepare(`SELECT id, tool_name, url, maker_name, email, status_token, updates_sent FROM submissions
    WHERE updates_ok = 1 AND week_date = ? AND status IN ('confirmed', 'launched') ORDER BY id`).bind(weekDate).all();
  const ready = [], unmatched = [];
  for (const row of results) {
    if (alreadySent(row, kind)) continue;
    const launch = matchLaunch(row, launches);
    if (launch) ready.push({ row, launch }); else unmatched.push(row.tool_name);
  }
  return { ready, unmatched };
}

// Sends one email; marks it sent only when Brevo accepted it. -> true/false. Never logs an address.
export async function sendUpdate(db, apiKey, kind, item, fetchImpl = fetch) {
  const { subject, text, html } = updateEmail(kind, item);
  try {
    const res = await fetchImpl(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: SENDER, to: [{ email: item.row.email }], replyTo: { email: SENDER.email }, subject, htmlContent: html, textContent: text,
        headers: { 'List-Unsubscribe': `<${statusUrl(item.row.status_token)}>` } }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) { console.error(`Launch email (${kind}) failed: Brevo answered HTTP ${res.status}`); return false; }
  } catch (e) { console.error(`Launch email (${kind}) failed: ${e && e.name ? e.name : 'error'}`); return false; }
  const sent = [...new Set([...sentList(item.row.updates_sent), kind])].join(',');
  await db.prepare('UPDATE submissions SET updates_sent = ? WHERE id = ?').bind(sent, item.row.id).run();
  return true;
}
