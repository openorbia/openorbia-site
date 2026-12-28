// /submit/status/?t=<token>: a maker's private status page for one submission (lib/slots.js has the statuses). The token is random
// (lib/forms.js newStatusToken) and is the only key: the page shows the tool, the Launch Week it holds, where it is in the queue and the
// founder's note, never the maker's name or email. noindex and no-store, so it is neither indexed nor cached.

import { esc } from './html.js';
import { layout } from './layout.js';
import { STATUSES, TIMELINE, weekNumber, weekRange } from './slots.js';
import { launchOpensAt, assetDeadlineAt, dayLabelLong, weekdayLabel } from './time.js';
import { findListed } from './duplicates.js';

// The maker's checklist: what is done and what is next, so nobody has to email to ask. "Logo and screenshots" and "Launch page" are
// done once the tool is in the site's own data (a launch is only added with its logo and 3 to 5 screenshots: scripts/launch-check.mjs).
//   -> [{ key, label, state: 'done' | 'now' | 'wait' | 'todo', text, href? }]
export function checklist(row) {
  const status = statusOf(row.status);
  const passed = status === 'confirmed' || status === 'launched';
  const page = row.url ? findListed(row.url) : null;
  const week = row.week_date ? `Week ${weekNumber(row.week_date)}, ${weekRange(row.week_date)}` : '';
  const due = row.week_date ? weekdayLabel(assetDeadlineAt(row.week_date)) : '';
  return [
    { key: 'sent', label: 'Submitted', state: 'done', text: 'We have your tool.' },
    passed ? { key: 'facts', label: 'Facts checked', state: 'done', text: 'Your free plan, license, card, setup and data match your official docs.' }
      : status === 'needs_changes' ? { key: 'facts', label: 'Facts checked', state: 'wait', text: 'Waiting on you: see the note above, and reply to our email.' }
        : { key: 'facts', label: 'Facts checked', state: 'now', text: status === 'checking' ? 'We are checking it against your official docs now.' : 'In the queue. We reply within 2 days.' },
    week && passed ? { key: 'week', label: 'Launch Week confirmed', state: 'done', text: `${week}. Voting opens ${dayLabelLong(launchOpensAt(row.week_date))}.` }
      : week ? { key: 'week', label: 'Launch Week confirmed', state: 'todo', text: `${week} is held for you. It is confirmed when your tool passes the check.` }
        : { key: 'week', label: 'Launch Week confirmed', state: 'todo', text: 'We suggest a week with room when your tool passes the check.' },
    page || status === 'launched' ? { key: 'assets', label: 'Logo and screenshots', state: 'done', text: 'Received. Thank you.' }
      : { key: 'assets', label: 'Logo and screenshots', state: passed ? 'now' : 'todo', text: due ? `Due by ${due}: a square logo (512 px or larger) and 3 to 5 screenshots (1280 × 800 or larger). Reply to our email with them, or a link to a folder.` : 'A square logo and 3 to 5 screenshots, due a week before your Launch Week.' },
    page ? { key: 'page', label: 'Launch page', state: 'done', text: 'Your launch page is ready.', href: page.href }
      : { key: 'page', label: 'Launch page', state: 'todo', text: 'Goes up once your logo and screenshots are in.' },
  ];
}
const MARK = { done: '✓', now: '•', wait: '!', todo: '' };
const STATE = { done: 'Done', now: 'In progress', wait: 'Waiting on you', todo: 'To do' };
const checklistHtml = items => `<ol class="checklist" aria-label="Your checklist">${items.map(i =>
  `<li class="ck-${i.state}"${i.state === 'now' || i.state === 'wait' ? ' aria-current="step"' : ''}><i aria-hidden="true">${MARK[i.state]}</i><div><b>${esc(i.label)}</b> <span class="sr-only">(${STATE[i.state]})</span><span>${esc(i.text)}${i.href ? ` <a href="${esc(i.href)}">See your launch page</a>` : ''}</span></div></li>`).join('')}</ol>`;

const SITE = 'https://www.openorbia.com';
export const TOKEN_RE = /^[A-Za-z0-9_-]{20,40}$/;
export const statusUrl = token => `${SITE}/submit/status/?t=${encodeURIComponent(token)}`;
const EMAIL = 'launch@openorbia.com';

const statusOf = s => (Object.hasOwn(STATUSES, s) ? s : s === 'approved' ? 'confirmed' : s === 'rejected' ? 'declined' : 'new');

export function renderStatus(row) {
  if (!row) {
    return layout({
      title: 'Submission not found | OpenOrbia', description: 'This status link is not valid.', path: '/submit/status/', noindex: true,
      body: `<section class="lboard-hero"><span class="badge"><i></i>Submission status</span><h1>We can't find <em>that submission</em>.</h1>
<p>Check that you opened the whole link from your confirmation email. If it still does not work, write to <a href="mailto:${EMAIL}">${EMAIL}</a>.</p></section>`,
    });
  }
  const status = statusOf(row.status);
  const info = STATUSES[status];
  const at = TIMELINE.indexOf(status);
  const line = at < 0 && status !== 'needs_changes' ? '' : checklistHtml(checklist(row));
  const note = row.review_note ? `<div class="callout"><b>Note from OpenOrbia:</b> ${esc(row.review_note)}</div>` : '';
  const off = status === 'declined' ? `<p><b>${esc(info.label)}.</b> ${esc(info.note)}</p>` : '';
  const badge = row.badge_url ? '<p>You added the OpenOrbia badge, so your tool is reviewed first. Thank you.</p>'
    : '<p>Want a faster review? Add the <a href="/makers/#badge-h">OpenOrbia badge</a> to your site or README and reply to our email with the page.</p>';
  return layout({
    title: `${row.tool_name}: submission status | OpenOrbia`, description: 'The status of a tool submitted to OpenOrbia.', path: '/submit/status/', noindex: true,
    body: `<section class="lboard-hero"><span class="badge"><i></i>Submission status</span><h1>${esc(row.tool_name)}: <em>${esc(info.label)}</em></h1>
<p>${esc(info.note)}</p></section>
<section class="hwc-status">
${off}${note}
${line}
${status === 'new' || status === 'checking' ? badge : ''}
${updatesForm(row)}
<p class="fine">Launching is free, and a slot is never sold. A tool goes live only after we check its facts against its official docs. Questions: <a href="mailto:${EMAIL}">${EMAIL}</a>. Keep this link to yourself.</p>
</section>`,
  });
}

// Launch emails (lib/maker-updates.js): the maker turns them on or off here. A plain form posting back to this page, so it works
// without JavaScript; the token in the address is the only key. Not shown before the column exists.
function updatesForm(row) {
  if (row.updates_ok === undefined || row.updates_ok === null || !row.token) return '';
  const on = Number(row.updates_ok) === 1;
  return `<form class="updates-form" method="post" action="/submit/status/?t=${encodeURIComponent(row.token)}">
<p><b>Launch emails: ${on ? 'on' : 'off'}.</b> ${on ? 'We email you when your launch goes live and when the final results are in.' : 'Turn them on to get an email when your launch goes live and when the final results are in.'}</p>
<input type="hidden" name="updates" value="${on ? 'off' : 'on'}"><button class="btn ghost" type="submit">${on ? 'Stop launch emails' : 'Email me launch updates'}</button>
</form>`;
}

const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' };

export async function statusResponse({ request, env }) {
  const token = new URL(request.url).searchParams.get('t') || '';
  let row = null;
  if (TOKEN_RE.test(token) && env && env.DB) {
    try {
      row = await env.DB.prepare('SELECT tool_name, url, status, week_date, review_note, badge_url, updates_ok FROM submissions WHERE status_token = ? LIMIT 1').bind(token).first();
    } catch {
      try { row = await env.DB.prepare('SELECT tool_name, url, status, week_date, review_note, badge_url FROM submissions WHERE status_token = ? LIMIT 1').bind(token).first(); } catch { row = null; }
    }
  }
  return new Response(renderStatus(row && { ...row, token }), { status: row ? 200 : 404, headers: HEADERS });
}

// POST /submit/status/?t=<token>  updates=on|off: the maker turns launch emails on or off, then sees the page again (303)
export async function updatesPost({ request, env }) {
  const url = new URL(request.url);
  const token = url.searchParams.get('t') || '';
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return new Response('Forbidden', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  if (!TOKEN_RE.test(token) || !env || !env.DB) return new Response(renderStatus(null), { status: 404, headers: HEADERS });
  let value = '';
  try { value = new URLSearchParams((await request.text()).slice(0, 200)).get('updates') || ''; } catch { /* unreadable */ }
  if (value === 'on' || value === 'off') {
    try { await env.DB.prepare('UPDATE submissions SET updates_ok = ? WHERE status_token = ?').bind(value === 'on' ? 1 : 0, token).run(); } catch { /* not migrated yet */ }
  }
  return new Response(null, { status: 303, headers: { location: `/submit/status/?t=${encodeURIComponent(token)}`, 'cache-control': 'no-store' } });
}
