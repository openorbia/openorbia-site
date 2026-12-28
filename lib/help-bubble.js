// "Need help?" on the maker pages (/submit/, its status page, /makers/, /launches/, a launch kit, a claim page): a small button in the
// corner opens a panel with instant answers, searchable as you type, and an "Ask us" box for anything else. Our own code, not a chat
// service: no third-party script, nothing loaded until the panel is used (the spam check starts only when someone types a message).
//
// It is not live chat, and says so: a person reads every message and replies by email (REPLY_TIME). Messages are saved in D1
// (help_messages), emailed to the public contact inbox with Reply going straight to the maker, and listed in Admin > Help messages.
// The answers below use the same words as the pages that own each rule (forms, makers, how voting works, claims).

import { esc } from './html.js';
import { asset } from './asset-versions.js';
import { windowSentence } from './voting-window.js';
import { SLOTS_PER_WEEK } from './slots.js';
import { CONTACT_EMAIL, FOUNDER } from './footer.js';
import { BREVO_URL, SENDER } from './email.js';
import { requestIsOurs } from './origin.js';
import { rateLimit } from './ratelimit.js';
import { visitor } from './visitor.js';
import { verifyTurnstile } from './turnstile.js';

// The Turnstile site key is a public value; the homepage waitlist (public/index.html) carries the same one (test/help-bubble.test.js)
export const HELP_SITE_KEY = '0x4AAAAAAFs-XgBfIiYO5loz';
export const REPLY_TIME = `${FOUNDER.name.split(' ')[0]} usually replies within a day.`;
export const HELP_LIMITS = { email: 254, message: 1000 };
export const HELP_RATE = { max: 5, windowSeconds: 3600 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

// The pages that show the bubble: the ones a maker uses
const HELP_PATHS = [/^\/submit\/(status\/)?$/, /^\/makers\/$/, /^\/launches\/$/, /^\/launch\/[a-z0-9-]+\/kit\/$/, /^\/tool\/[a-z0-9-]+\/claim\/$/, /^\/claim\/[a-z0-9-]+\/$/];
export const helpOn = path => HELP_PATHS.some(re => re.test(String(path || '')));

// [question, answer parts, extra words people type]. A part is text, or [text, href] for a link.
// A function, not a constant: lib/slots.js reaches this file through lib/layout.js, so SLOTS_PER_WEEK is read only when the page is built
export const helpAnswers = () => [
  ['When does my tool launch?', ['Every Launch Week starts on a Monday. On ', ['Submit a tool', '/submit/'], ` you pick a week with room (each week has ${SLOTS_PER_WEEK} slots), and your private status page shows the week you have. Your slot is held while we check your tool.`], 'date week day schedule slot when'],
  ['How long does the review take?', ['We check every tool against its official docs (licence, free plan, card, data, activity) and reply within 2 days with a decision or any questions.'], 'approve approved accepted wait time check review'],
  ['Where can I see my submission’s status?', ['The confirmation email has your private status link, and so does the screen after you submit. Keep it to yourself: anyone with it can see the status of your submission.'], 'status link track lost email submitted'],
  ['How do I get a faster review?', ['Add the OpenOrbia badge to your site or README, then paste where it is in the “Faster review” box on ', ['Submit a tool', '/submit/'], '. Tools that show the badge are reviewed first. The badges are on ', ['For makers', '/makers/#badge-h'], '.'], 'badge fast quick priority sooner'],
  ['The week I want is full. What now?', ['Pick another week with room on ', ['Submit a tool', '/submit/'], '. Weeks fill in order, and new weeks open as each one ends.'], 'full no room slots taken'],
  ['How do I change my listing?', ['Use “Claim this listing” at the bottom of your tool’s page. Once your badge or link is found, you can send us changes, and we check each one against your official docs before it goes live. Or email ', ['launch@openorbia.com', 'mailto:launch@openorbia.com'], '.'], 'edit update wrong fact change logo description correct'],
  ['How do I get “Verified maker”?', ['Link to your tool’s OpenOrbia page from your website or GitHub README (the “Listed on OpenOrbia” badge does it), then press “Check my badge” on the claim page, linked at the bottom of your tool’s page.'], 'verify verified claim own owner maker'],
  ['Where is my launch image and badge?', ['Once your tool is in a Launch Week lineup, it has a maker kit at openorbia.com/launch/<your tool>/kit/: a launch card to download, your badges, and text for your posts. Your launch page links to it too, under the vote button: “For the maker: get your badge”.'], 'kit image card share post badge download'],
  ['How does voting work?', [`Anyone can upvote each launch once per week, with no sign-in. ${windowSentence()} `, ['How voting works', '/how-voting-works/'], ' has the details.'], 'vote votes upvote rank ranking leaderboard win'],
  ['Does launching cost anything?', ['No. Launching on OpenOrbia is free and always will be, and nobody can pay to be ranked higher.'], 'price cost pay paid fee money free'],
  ['Can a paid tool launch?', ['Only if its free part is real: an open-source license, or a free plan with no trial and no credit card needed for that free part.'], 'paid trial freemium card credit pricing plan'],
];

const part = p => (Array.isArray(p) ? `<a href="${esc(p[1])}">${esc(p[0])}</a>` : esc(p));
const plain = p => (Array.isArray(p) ? p[0] : p);

// The bubble: a button and a dialog. help.js does the rest; without JavaScript the button links to the FAQ.
export function helpBubble() {
  const answers = helpAnswers().map(([q, a, k], i) => `<details class="hb-a" data-words="${esc(`${q} ${a.map(plain).join(' ')} ${k}`.toLowerCase())}"><summary id="hb-q${i}">${esc(q)}</summary><p>${a.map(part).join('')}</p></details>`).join('');
  return `<div class="hb" id="hb">
<a class="hb-btn" id="hb-btn" href="/faq/" aria-haspopup="dialog" aria-controls="hb-panel" aria-expanded="false"><span class="hb-dot" aria-hidden="true"></span><span class="hb-btn-t">Need help?</span></a>
<section class="hb-panel" id="hb-panel" role="dialog" aria-modal="false" aria-labelledby="hb-h" hidden>
  <header class="hb-head"><div class="hb-orb" aria-hidden="true"><i></i></div><div><h2 id="hb-h">How can we help?</h2><p>${esc(REPLY_TIME)}</p></div><button class="hb-x" type="button" id="hb-x" aria-label="Close help">×</button></header>
  <div class="hb-body">
    <label class="hb-find-l" for="hb-find">Search answers</label>
    <input class="hb-find" id="hb-find" type="search" placeholder="e.g. when does my tool launch?" autocomplete="off" enterkeyhint="search">
    <div class="hb-list" id="hb-list">${answers}</div>
    <p class="hb-none" id="hb-none" hidden>No answer for that yet. Ask us below.</p>
    <form class="hb-ask" id="hb-ask" action="/api/help" method="post" novalidate>
      <h3>Ask us</h3>
      <label for="hb-msg">Your question</label>
      <textarea id="hb-msg" name="message" rows="3" maxlength="${HELP_LIMITS.message}" required></textarea>
      <label for="hb-email">Your email, for the reply</label>
      <input id="hb-email" name="email" type="email" maxlength="${HELP_LIMITS.email}" required autocomplete="email">
      <div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div>
      <div data-check-later hidden><div class="cf-turnstile" data-sitekey="${HELP_SITE_KEY}" data-theme="dark" data-appearance="interaction-only"></div></div>
      <button class="btn pri hb-send" type="submit" id="hb-send">Send</button>
      <p class="hb-msg" id="hb-out" role="status" aria-live="polite"></p>
      <p class="hb-fine">A person reads every message. No chatbot. Your email is only used to reply.</p>
    </form>
  </div>
</section>
</div>
<script src="${asset('help.js')}" data-turnstile="${asset('turnstile.js')}" defer></script>`;
}

// ---- POST /api/help ----

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
const fail = (status, code, error, extra) => json(status, { ok: false, code, error }, extra);
const text = v => (typeof v === 'string' ? v.replace(CONTROL, '').trim() : '');

export function checkHelp(body) {
  const message = text(body.message);
  if (message.length < 3) return { error: 'message', message: 'Please write your question.' };
  if (message.length > HELP_LIMITS.message) return { error: 'message', message: `Please keep it to ${HELP_LIMITS.message} characters.` };
  const email = text(body.email).toLowerCase();
  if (!email || email.length > HELP_LIMITS.email || !EMAIL_RE.test(email)) return { error: 'email', message: 'Please enter a valid email, so we can reply.' };
  const page = text(body.page);
  return { value: { message, email, page: helpOn(page) ? page : '' } };
}

// The note to OpenOrbia's inbox: Reply goes straight to the maker. Never logged.
export function helpNoticeEmail(v) {
  const subject = `Help: ${v.message.replace(/\s+/g, ' ').slice(0, 70)}`;
  const textBody = `Question: ${v.message}\nFrom: ${v.email}\nPage: ${v.page ? `https://www.openorbia.com${v.page}` : 'unknown'}\n\nReply to this email to answer them. Mark it answered in Admin > Help messages.\n`;
  const html = `<p style="font-family:Arial,sans-serif;font-size:14px;white-space:pre-wrap">${esc(v.message)}</p><p style="font-family:Arial,sans-serif;font-size:13px;color:#6b7280">From ${esc(v.email)}${v.page ? ` on ${esc(v.page)}` : ''}. Reply to this email to answer them.</p>`;
  return { subject, text: textBody, html };
}

async function sendHelpNotice({ apiKey, value, fetchImpl }) {
  if (!apiKey) { console.error('Help notice skipped: BREVO_API_KEY is not set for this deployment'); return false; }
  try {
    const { subject, text: textContent, html } = helpNoticeEmail(value);
    const res = await fetchImpl(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: SENDER, to: [{ email: CONTACT_EMAIL }], replyTo: { email: value.email }, subject, htmlContent: html, textContent }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error(`Help notice failed: Brevo answered HTTP ${res.status}`);
    return res.ok;
  } catch (e) {
    console.error(`Help notice failed: ${e && e.name ? e.name : 'error'} while calling Brevo`);
    return false;
  }
}

export async function handleHelp({ request, env, now = Date.now(), fetchImpl = fetch, waitUntil }) {
  if (!requestIsOurs(request)) return fail(403, 'forbidden_origin', 'This form can only be sent from openorbia.com.');
  const secret = env.VOTE_SECRET;
  if (!env.DB || typeof secret !== 'string' || !secret || typeof env.TURNSTILE_SECRET_KEY !== 'string' || !env.TURNSTILE_SECRET_KEY) {
    return fail(503, 'not_configured', `Messages are not available right now. Please email ${CONTACT_EMAIL}.`);
  }
  try {
    const limited = await rateLimit(env.DB, secret, { scope: 'help', ...HELP_RATE }, visitor(request), now);
    if (limited) return fail(429, 'rate_limited', `You have sent several messages in the last hour. Please email ${CONTACT_EMAIL} instead.`, { 'retry-after': String(limited.wait) });
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return fail(415, 'unsupported_media_type', 'Send the form as JSON.');
    const raw = await request.text();
    if (raw.length > 6000) return fail(400, 'bad_request', 'That message is too large.');
    let body;
    try { body = JSON.parse(raw); } catch { return fail(400, 'bad_request', 'That request could not be read.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_request', 'That request could not be read.');
    if (text(body.company)) return json(200, { ok: true, message: 'Thanks, we got it.' });

    const checked = checkHelp(body);
    if (checked.error) return json(400, { ok: false, code: 'invalid', field: checked.error, error: checked.message });
    const human = await verifyTurnstile({ secret: env.TURNSTILE_SECRET_KEY, token: body.turnstile, fetchImpl });
    if (human === 'failed') return fail(400, 'turnstile_failed', `We couldn't confirm you're human. Please try again, or email ${CONTACT_EMAIL}.`);
    if (human === 'unavailable') return fail(503, 'turnstile_unavailable', `We couldn't reach the verification service. Please try again in a minute, or email ${CONTACT_EMAIL}.`);

    const v = checked.value;
    await env.DB.prepare('INSERT INTO help_messages (page, email, message, status) VALUES (?, ?, ?, ?)').bind(v.page, v.email, v.message, 'new').run();
    const task = sendHelpNotice({ apiKey: env.BREVO_API_KEY, value: v, fetchImpl });
    if (typeof waitUntil === 'function') waitUntil(task); else await task;
    return json(200, { ok: true, message: `Thanks, we got it. ${REPLY_TIME} The reply goes to ${v.email}.` });
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return fail(503, 'not_ready', `Messages are being set up. Please email ${CONTACT_EMAIL}.`);
    return fail(500, 'server_error', `Something went wrong on our side. Please email ${CONTACT_EMAIL}.`);
  }
}
