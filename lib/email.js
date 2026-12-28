// The emails OpenOrbia sends through Brevo's transactional email API (https://developers.brevo.com): the waitlist welcome email and
// the /submit/ and /request/ confirmations.
// Needs the Pages secret BREVO_API_KEY and a verified sender launch@openorbia.com in Brevo. Sending never throws:
// a failed email is logged (without the address) and the signup still succeeds.

import { esc } from './html.js';
import { FIRST_LAUNCH_WEEK } from './site.js';
import { launchOpensAt, launchClosesAt, dayLabelLong } from './time.js';
import { closesText, closesPhrase } from './voting-window.js';

export const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
export const SENDER = { name: 'OpenOrbia', email: 'launch@openorbia.com' };
// ---- the waitlist welcome email ----
//
// Email-safe on purpose: tables, inline styles, system fonts, no scripts and no web fonts. The header's stars and orbit are one hosted
// PNG (public/email/header.png, made by scripts/build-email-art.mjs) over a solid navy cell, so it still reads when images are blocked.
// The purple-to-cyan line is a solid purple cell with the gradient on top for the clients that draw it. The three cards are table
// cells that stack on phones (the media query), and the dark-mode rules keep the body readable in clients that honour them; clients
// that invert colours themselves (Gmail's apps) keep the navy header and footer dark and the text dark-on-light or light-on-dark.

const SITE = 'https://www.openorbia.com';
export const WELCOME_PREVIEW = 'Free AI tools, with the catch spelled out.';
export const EMAIL_ART = `${SITE}/email/header.png`;
const LOGO = `${SITE}/icon-512.png`;
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const NAVY = '#0b1026', PURPLE = '#6d28d9', VIOLET = '#8b5cf6', CYAN = '#22d3ee', INK = '#1f2433', MUTED = '#5b6280';

// The three things every listing shows, and what the next emails are (the founder's plan, 2026-11-03)
const CARDS = [
  ['What’s free', 'The real free limits, not the marketing line.'],
  ['What it needs', 'Accounts, hardware, models or paid keys it depends on.'],
  ['The catch', 'The biggest limit or trade-off, stated up front.'],
];
// What happens next, from the signup's point in time: before the first launch week, while it is open, or after voting closed
const nextSteps = launch => ({
  before: [
    `The week before ${launch.short}: the Launch Week ${launch.week} lineup.`,
    `${launch.long}: launch day. Vote for the tools you like; voting closes that ${closesPhrase(launch.date)}.`,
    'After that: at most one email a week with new free tools.',
  ],
  live: [
    `Launch Week ${launch.week} is live now: vote for the tools you like at ${SITE}/launches/ until ${launch.closes} at ${closesText(launch.date)}.`,
    'After that: at most one email a week with new free tools.',
  ],
  after: [
    `Launch Week ${launch.week} results: ${SITE}/launches/week-${launch.week}/results/`,
    'From now on: at most one email a week with new free tools.',
  ],
}[launch.stage]);

// The first launch week's dates and where `now` falls: 'before' it opens, 'live' while voting is open, 'after' it closes
function launchDates(now = Date.now()) {
  const opens = launchOpensAt(FIRST_LAUNCH_WEEK.date), closes = launchClosesAt(FIRST_LAUNCH_WEEK.date);
  const long = Number.isNaN(opens) ? 'Launch day' : dayLabelLong(opens);             // "Monday, Nov 23, 2026"
  const short = long.split(', ')[1] || long, week = FIRST_LAUNCH_WEEK.week;
  const stage = Number.isNaN(opens) || now < opens ? 'before' : now < closes ? 'live' : 'after';
  const badge = { before: `Launch Week ${week} · ${long}`, live: `Launch Week ${week} · live now`, after: 'New free AI tools every Monday' }[stage];
  const subject = { before: `You’re in. OpenOrbia launches ${short}`, live: `You’re in. Launch Week ${week} is live`, after: 'You’re in. New free AI tools every week' }[stage];
  return { week, date: FIRST_LAUNCH_WEEK.date, long, short, closes: Number.isNaN(closes) ? '' : dayLabelLong(closes), stage, badge, subject };
}

// -> { subject, preview, text, html }. `unsubscribeUrl` is this signup's own link (lib/unsubscribe.js); without one (no server
// secret, for example in local development) the footer asks the reader to reply instead. `now` (ms) picks the wording.
export function welcomeEmail(role, { unsubscribeUrl = '', now = Date.now() } = {}) {
  const launch = launchDates(now);
  const steps = nextSteps(launch);
  const intro = 'Thanks for signing up. OpenOrbia lists free AI tools: open source, or a real free plan with no trial and no card to sign up. Any paid service a tool needs is shown up front. We check each one against its official docs, so you know three things before you install anything:';
  const unsub = unsubscribeUrl
    ? { text: `Unsubscribe: ${unsubscribeUrl}`, html: `<a href="${esc(unsubscribeUrl)}" style="color:${CYAN};text-decoration:underline">Unsubscribe</a>` }
    : { text: 'To unsubscribe, reply to this email.', html: 'To unsubscribe, reply to this email.' };

  const text = [
    'You’re subscribed.',
    launch.badge,
    '',
    intro,
    '',
    ...CARDS.map(([t, d]) => `* ${t}: ${d}`),
    '',
    'What happens next',
    ...steps.map((s, i) => `${i + 1}. ${s}`),
    '',
    `Browse the tools: ${SITE}/`,
    '',
    `Building a free AI tool? Launch it on OpenOrbia, free: ${SITE}/makers/`,
    '',
    'Khaja, founder of OpenOrbia',
    '',
    'P.S. Hit reply and tell me which task you want a free AI tool for. Your answer shapes the next launches.',
    '',
    '--',
    'You’re getting this because you signed up for Monday’s launches at openorbia.com.',
    unsub.text,
    '',
  ].join('\n');

  const p = (s, extra = '') => `<p class="oo-text" style="margin:0 0 16px;font:16px/26px ${FONT};color:${INK};${extra}">${s}</p>`;
  // each card is a table cell, so the three share one height; spacer cells between them hide on phones, where the cards stack
  const card = ([t, d]) => `<td class="oo-card oo-card-bg" valign="top" width="32%" bgcolor="#f4f2fe" style="background:#f4f2fe;border:1px solid #e4defc;border-radius:12px;padding:14px 14px 16px">
          <p class="oo-text" style="margin:0 0 6px;font:700 15px/20px ${FONT};color:${INK}">${esc(t)}</p>
          <p class="oo-muted" style="margin:0;font:14px/20px ${FONT};color:${MUTED}">${esc(d)}</p>
        </td>`;
  const gap = '<td class="oo-gap" width="2%" style="font-size:0;line-height:0">&nbsp;</td>';
  const step = (s, i) => `<tr>
            <td valign="top" width="34" style="padding:0 12px 14px 0"><div style="width:28px;height:28px;border-radius:14px;background:${VIOLET};color:#ffffff;font:700 14px/28px ${FONT};text-align:center">${i + 1}</div></td>
            <td valign="top" class="oo-text" style="padding:3px 0 14px;font:16px/24px ${FONT};color:${INK}">${esc(s)}</td>
          </tr>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(launch.subject)}</title>
<style>
  body{margin:0;padding:0;width:100%;-webkit-text-size-adjust:100%}
  @media (max-width:620px){
    .oo-wrap{width:100%!important}
    .oo-px{padding-left:22px!important;padding-right:22px!important}
    .oo-h1{font-size:32px!important;line-height:38px!important}
    .oo-card{display:block!important;width:100%!important;box-sizing:border-box;margin:0 0 10px!important}
    .oo-gap{display:none!important}
  }
  @media (prefers-color-scheme:dark){
    .oo-page{background:#060918!important}
    .oo-body{background:#11162e!important}
    .oo-text{color:#e8ebf7!important}
    .oo-muted{color:#b3bad4!important}
    .oo-card-bg{background:#1a2042!important;border-color:#2c3466!important}
  }
</style>
</head>
<body class="oo-page" style="margin:0;padding:0;background:#eef0f7">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${esc(WELCOME_PREVIEW)}${'&#8199;&#65279;&#847; '.repeat(40)}</div>
<table role="presentation" class="oo-page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eef0f7" style="background:#eef0f7">
  <tr><td align="center" style="padding:24px 12px">
    <table role="presentation" class="oo-wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px">
      <tr><td class="oo-px" bgcolor="${NAVY}" background="${EMAIL_ART}" style="background:${NAVY} url('${EMAIL_ART}') center top / cover no-repeat;border-radius:16px 16px 0 0;padding:28px 36px 34px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td valign="middle" style="padding-right:10px"><img src="${LOGO}" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px"></td>
          <td valign="middle" style="font:800 20px/24px ${FONT};color:#ffffff;letter-spacing:-0.3px">OpenOrbia</td>
        </tr></table>
        <h1 class="oo-h1" style="margin:30px 0 18px;font:800 40px/46px ${FONT};color:#ffffff;letter-spacing:-0.5px">You’re subscribed.</h1>
        <span style="display:inline-block;padding:7px 13px;border:1px solid ${CYAN};border-radius:999px;background:#0d2633;font:600 12px/16px ${MONO};letter-spacing:0.6px;text-transform:uppercase;color:${CYAN}">${esc(launch.badge)}</span>
      </td></tr>
      <tr><td height="4" bgcolor="${VIOLET}" style="height:4px;line-height:4px;font-size:0;background:${VIOLET};background-image:linear-gradient(90deg,${VIOLET},${CYAN})">&nbsp;</td></tr>
      <tr><td class="oo-px oo-body" bgcolor="#ffffff" style="background:#ffffff;padding:32px 36px 28px">
        ${p(esc(intro))}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 14px"><tr>
        ${CARDS.map(card).join(`\n        ${gap}\n        `)}
        </tr></table>
        <p class="oo-text" style="margin:8px 0 14px;font:700 18px/24px ${FONT};color:${INK}">What happens next</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          ${steps.map(step).join('\n          ')}
        </table>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 26px"><tr><td bgcolor="${PURPLE}" style="border-radius:10px;background:${PURPLE}">
          <a href="${SITE}/" style="display:inline-block;padding:14px 28px;font:700 16px/20px ${FONT};color:#ffffff;text-decoration:none;border-radius:10px">Browse the tools</a>
        </td></tr></table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px"><tr><td bgcolor="${NAVY}" style="background:${NAVY};border-radius:12px;padding:18px 20px">
          <a href="${SITE}/makers/" style="font:15px/22px ${FONT};color:#ffffff;text-decoration:none"><b>Building a free AI tool?</b> Launch it on OpenOrbia, free <span style="color:${CYAN}">&rarr;</span></a>
        </td></tr></table>
        ${p('Khaja, founder of OpenOrbia', 'margin:0 0 18px;font-weight:600')}
        ${p('<b>P.S.</b> Hit reply and tell me which task you want a free AI tool for. Your answer shapes the next launches.', `margin:0;color:${MUTED}`)}
      </td></tr>
      <tr><td class="oo-px" bgcolor="${NAVY}" style="background:${NAVY};border-radius:0 0 16px 16px;padding:22px 36px 24px;font:12px/19px ${FONT};color:#a9b2d4">
        You’re getting this because you signed up for Monday’s launches at <a href="${SITE}/" style="color:#ffffff;text-decoration:none">openorbia.com</a>.<br>
        ${unsub.html}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>
`;
  return { subject: launch.subject, preview: WELCOME_PREVIEW, text, html };
}

// Brevo's error body is JSON like {"code":"invalid_parameter","message":"..."}; keep the code and message, minus anything private
function brevoReason(text, { apiKey, to }) {
  let code = '', message = text;
  try { const j = JSON.parse(text); code = j.code || ''; message = j.message || ''; } catch { /* not JSON: use the text */ }
  const clean = String(message).split(to).join('[recipient]').split(apiKey).join('[key]').replace(/\s+/g, ' ').slice(0, 300);
  return `${code ? `code=${code} ` : ''}message="${clean}"`;
}

// -> true when Brevo accepted the email; false otherwise (never throws). Every outcome is logged, never the key or the address.
export async function sendWelcome({ apiKey, to, role, unsubscribeUrl = '', fetchImpl = fetch }) {
  if (!apiKey) { console.error('Welcome email skipped: BREVO_API_KEY is not set for this deployment'); return false; }
  try {
    const { subject, text, html } = welcomeEmail(role, { unsubscribeUrl });
    const headers = unsubscribeUrl ? { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined;
    console.log(`Welcome email: sending to Brevo (role=${role})`);
    const res = await fetchImpl(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: SENDER, to: [{ email: to }], replyTo: { email: SENDER.email }, subject, htmlContent: html, textContent: text, ...(headers ? { headers } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const reason = brevoReason(await res.text().catch(() => ''), { apiKey, to });
      console.error(`Welcome email failed: Brevo answered HTTP ${res.status} ${reason}`);
      return false;
    }
    console.log(`Welcome email accepted by Brevo: HTTP ${res.status}`);
    return true;
  } catch (e) {
    console.error(`Welcome email failed: ${e && e.name ? e.name : 'error'} while calling Brevo`); // no address, no key, no message text
    return false;
  }
}

// ---- confirmation for the /submit/ and /request/ forms ----

// -> { subject, text, html } for kind 'submit' (name = the tool) or 'request' (name = what they asked for). A submission is told we reply within 2 days.
export function confirmationEmail(kind, name, statusUrl = '') {
  const what = kind === 'submit'
    ? [`We got your submission of ${name} to OpenOrbia. Thank you! This confirms we've received it. It isn't approved yet. We check every tool against its official docs (licence, free plan, card, data, activity) before listing it, and we'll reply within 2 days with a decision or any questions.`,
      ...(statusUrl ? [`Follow your submission and your Launch Week slot on your private status page: ${statusUrl}`, 'Keep this link to yourself: anyone with it can see the status of your submission.'] : [])]
    : [`We got your question to OpenOrbia: ${name}`, 'We will look through the tools we list for a free one that fits, and write to you at this address if we find one.'];
  const footer = "You're getting this because this address was entered on a form at openorbia.com. Reply to this email if it wasn't you.";
  const textBody = `${what.join('\n\n')}\n\n-- \n${footer}\n`;
  const html = `<p>${what.map(esc).join('</p>\n<p>')}</p>\n<p style="color:#6b7280;font-size:13px">${esc(footer)}</p>`;
  return { subject: kind === 'submit' ? 'We got your tool submission' : 'We got your question', text: textBody, html };
}

// -> true when Brevo accepted it; false otherwise (never throws, never logs the address, the key or what was typed).
// Without a BREVO_API_KEY (the preview has none) nothing is sent and nothing fails.
export async function sendFormConfirmation({ apiKey, to, kind, name, statusUrl = '', fetchImpl = fetch }) {
  if (!apiKey) { console.error(`Form confirmation skipped (${kind}): BREVO_API_KEY is not set for this deployment`); return false; }
  try {
    const { subject, text, html } = confirmationEmail(kind, name, statusUrl);
    const res = await fetchImpl(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: SENDER, to: [{ email: to }], replyTo: { email: SENDER.email }, subject, htmlContent: html, textContent: text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) { console.error(`Form confirmation failed (${kind}): Brevo answered HTTP ${res.status}`); return false; }
    return true;
  } catch (e) {
    console.error(`Form confirmation failed (${kind}): ${e && e.name ? e.name : 'error'} while calling Brevo`);
    return false;
  }
}

// A note to OpenOrbia for each "Find my free setup" question, including the "Stuck?" help from tool pages (lib/stuck-help.js), so
// the founder sees it in the inbox and answers by hand: Reply goes straight to the visitor when they left an email. Sent to the public
// contact address (lib/footer.js), never to an address kept in the code. The visitor's address is only in the email, never logged.
//   v: the checked request (lib/forms.js checkRequest); audience: its label
export function requestNoticeEmail(v, audience) {
  const musts = [v.no_install && 'no install', v.no_card && 'no credit card', v.runs_locally && 'runs on their own computer'].filter(Boolean);
  const rows = [
    ['Question', v.task],
    ['Who it is for', audience],
    ['It must be', musts.length ? musts.join(', ') : 'nothing ticked'],
    ['Their email', v.email || 'none given, so no reply is possible'],
    ['May we publish it?', v.publish_ok ? 'Yes, without their email' : 'No'],
  ];
  const subject = `${/^I'm stuck/.test(v.task) ? 'Stuck' : 'Question'}: ${v.task.replace(/\s+/g, ' ').slice(0, 70)}`;
  const text = `${rows.map(([k, val]) => `${k}: ${val}`).join('\n')}\n\n${v.email ? 'Reply to this email to answer them.' : 'They left no email.'}\n`;
  const html = `<table cellpadding="6" style="border-collapse:collapse;font-family:${FONT};font-size:14px;color:${INK}">${rows.map(([k, val]) =>
    `<tr><th align="left" style="color:${MUTED};font-weight:600;vertical-align:top">${esc(k)}</th><td>${esc(val)}</td></tr>`).join('')}</table>` +
    `<p style="font-family:${FONT};font-size:13px;color:${MUTED}">${v.email ? 'Reply to this email to answer them.' : 'They left no email.'}</p>`;
  return { subject, text, html };
}

// -> true when Brevo accepted it; false otherwise (never throws, never logs what was typed or the address)
export async function sendRequestNotice({ apiKey, to, value, audience, fetchImpl = fetch }) {
  if (!apiKey) { console.error('Request notice skipped: BREVO_API_KEY is not set for this deployment'); return false; }
  try {
    const { subject, text, html } = requestNoticeEmail(value, audience);
    const res = await fetchImpl(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: SENDER, to: [{ email: to }], replyTo: { email: value.email || SENDER.email }, subject, htmlContent: html, textContent: text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) { console.error(`Request notice failed: Brevo answered HTTP ${res.status}`); return false; }
    return true;
  } catch (e) {
    console.error(`Request notice failed: ${e && e.name ? e.name : 'error'} while calling Brevo`);
    return false;
  }
}

// Tells the founder that a Launchpad Boost started (lib/boost.js), so the promised re-check, newsletter and social mentions get done
export async function sendBoostNotice({ apiKey, to, tool, kind, fetchImpl = fetch }) {
  if (!apiKey) return false;
  const text = `${tool.name} (${tool.slug}) has a ${kind === 'paid' ? 'paid' : 'free anniversary'} Launchpad Boost.\n\nTo do: re-check its listing within 12 hours, include it in this week's newsletter, and post it on X and LinkedIn.`;
  try {
    const res = await fetchImpl(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: SENDER, to: [{ email: to }], subject: `Boost started: ${tool.name}`, textContent: text }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch { return false; }
}

// Every submission to /submit/ is emailed to the launch inbox (lib/forms.js), with the Launch Week the maker picked in the subject; Reply
// goes to the maker. Two cases:
//   saved: true   the usual one: it is saved and waits on the admin page; the email says so and links there
//   saved: false  the safety net: the database couldn't save it, so this email is the only copy
// Nothing typed is logged.
//   v: the checked submission (lib/forms.js checkSubmission); week: "Week 9 (Monday, Jan 18)" or '' for any week with room
// the form's codes in plain words (the same labels as lib/forms.js, kept here so email.js doesn't import forms.js, which imports it)
const LABELS = {
  free_kind: { open_source: 'Open source', free_plan: 'A real free plan' },
  card_required: { no: 'No card needed', yes: 'Card required', unknown: 'Not sure' },
  paid_level: { none: 'None', optional: 'Optional', required: 'Required' },
  category: { biz: 'Small businesses', job: 'Job seekers', sec: 'Security teams', dev: 'Developers', other: 'Something else' },
  setup: { browser: 'In the browser, nothing to install', desktop: 'Desktop app', selfhost: 'Install or self-host', other: 'Something else' },
};
const label = (field, value) => (LABELS[field] && LABELS[field][value]) || value;

export function submissionNoticeEmail(v0, { saved = false, week = '' } = {}) {
  const v = { ...v0 };
  for (const f of Object.keys(LABELS)) if (v[f]) v[f] = label(f, v[f]);
  const rows = [
    ['Tool', v.tool_name], ['Link', v.url], ['One line', v.description], ['Maker', v.maker_name], ['Their email', v.email],
    ['Open source or free plan', v.free_kind], ['Card needed', v.card_required], ['Paid service', `${v.paid_level}${v.paid_deps ? `: ${v.paid_deps}` : ''}`],
    ['License', v.license], ['What\'s free', v.free_tier], ['Pricing page', v.pricing_url], ['The catch', v.catch_note],
    ['Who it is for', v.category], ['Setup', v.setup], ['Launch Week asked for', week || v.week_date || 'any week with room'],
    ['Logo or image', v.image_url], ['Assets', v.assets_link], ['Badge page', v.badge_url], ['Their story', v.maker_story],
  ].filter(([, val]) => val);
  const name = String(v.tool_name).replace(/\s+/g, ' ').slice(0, 70);
  const subject = saved
    ? `New launch submission: ${name} · ${week || 'any week with room'}`
    : `Submission (saved by email): ${name}`;
  const note = saved
    ? `${name} was submitted${week ? ` for Launch Week ${week.replace(/^Week /, '')}` : ', for the first Launch Week with room'}. It is saved and waiting on the admin page: https://www.openorbia.com/admin/ . Reply goes to the maker.`
    : 'The database could not save this submission, so it came here instead. It is not on the admin page: reply to the maker from here.';
  const text = `${note}\n\n${rows.map(([k, val]) => `${k}: ${val}`).join('\n')}\n`;
  const html = `<p style="font-family:${FONT};font-size:14px;color:${INK}">${esc(note)}</p><table cellpadding="6" style="border-collapse:collapse;font-family:${FONT};font-size:14px;color:${INK}">${rows.map(([k, val]) =>
    `<tr><th align="left" style="color:${MUTED};font-weight:600;vertical-align:top">${esc(k)}</th><td>${esc(val)}</td></tr>`).join('')}</table>`;
  return { subject, text, html };
}

// -> true when Brevo accepted it; false otherwise (never throws, never logs what was typed or the address)
export async function sendSubmissionNotice({ apiKey, to, value, saved = false, week = '', fetchImpl = fetch }) {
  if (!apiKey) { console.error('Submission notice skipped: BREVO_API_KEY is not set for this deployment'); return false; }
  try {
    const { subject, text, html } = submissionNoticeEmail(value, { saved, week });
    const res = await fetchImpl(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: SENDER, to: [{ email: to }], replyTo: { email: value.email || SENDER.email }, subject, htmlContent: html, textContent: text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) { console.error(`Submission notice failed: Brevo answered HTTP ${res.status}`); return false; }
    return true;
  } catch (e) {
    console.error(`Submission notice failed: ${e && e.name ? e.name : 'error'} while calling Brevo`);
    return false;
  }
}
