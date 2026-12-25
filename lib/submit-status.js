// /submit/status/?t=<token>: a maker's private status page for one submission (lib/slots.js has the statuses). The token is random
// (lib/forms.js newStatusToken) and is the only key: the page shows the tool, the Launch Week it holds, where it is in the queue and the
// founder's note, never the maker's name or email. noindex and no-store, so it is neither indexed nor cached.

import { esc } from './html.js';
import { layout } from './layout.js';
import { STATUSES, TIMELINE, weekNumber, weekRange } from './slots.js';
import { launchOpensAt, assetDeadlineAt, dayLabelLong, weekdayLabel } from './time.js';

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
  const line = `<ol class="steps">${TIMELINE.map((k, i) => {
    const mark = at < 0 ? '' : i < at ? ' (done)' : i === at ? ' (now)' : '';
    return `<li${i === at ? ' aria-current="step"' : ''}><b>${esc(STATUSES[k].label)}${esc(mark)}</b><span>${esc(STATUSES[k].note)}</span></li>`;
  }).join('')}</ol>`;
  const week = row.week_date
    ? `<p><b>Your Launch Week:</b> Week ${weekNumber(row.week_date)}, ${esc(weekRange(row.week_date))}. It opens ${esc(dayLabelLong(launchOpensAt(row.week_date)))}; send your logo and screenshots by ${esc(weekdayLabel(assetDeadlineAt(row.week_date)))}.</p>`
    : '<p><b>Your Launch Week:</b> not picked. We will suggest one when your tool passes the check.</p>';
  const note = row.review_note ? `<div class="callout"><b>Note from OpenOrbia:</b> ${esc(row.review_note)}</div>` : '';
  const off = at < 0 ? `<p><b>${esc(info.label)}.</b> ${esc(info.note)}</p>` : '';
  const badge = row.badge_url ? '<p>You added the OpenOrbia badge, so your tool is reviewed first. Thank you.</p>'
    : '<p>Want a faster review? Add the <a href="/makers/#badge-h">OpenOrbia badge</a> to your site or README and reply to our email with the page.</p>';
  return layout({
    title: `${row.tool_name}: submission status | OpenOrbia`, description: 'The status of a tool submitted to OpenOrbia.', path: '/submit/status/', noindex: true,
    body: `<section class="lboard-hero"><span class="badge"><i></i>Submission status</span><h1>${esc(row.tool_name)}: <em>${esc(info.label)}</em></h1>
<p>${esc(info.note)}</p></section>
<section class="hwc-status">
${off}${note}${week}
${line}
${status === 'new' || status === 'checking' ? badge : ''}
<p class="fine">Launching is free, and a slot is never sold. A tool goes live only after we check its facts against its official docs. Questions: <a href="mailto:${EMAIL}">${EMAIL}</a>. Keep this link to yourself.</p>
</section>`,
  });
}

const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' };

export async function statusResponse({ request, env }) {
  const token = new URL(request.url).searchParams.get('t') || '';
  let row = null;
  if (TOKEN_RE.test(token) && env && env.DB) {
    try {
      row = await env.DB.prepare('SELECT tool_name, status, week_date, review_note, badge_url FROM submissions WHERE status_token = ? LIMIT 1').bind(token).first();
    } catch { row = null; }
  }
  return new Response(renderStatus(row), { status: row ? 200 : 404, headers: HEADERS });
}
