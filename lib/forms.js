// POST /api/submit (a maker submits a tool) and POST /api/request ("Find me a free tool"). Both take JSON and answer JSON.
//
// Order of checks: our own pages only (lib/origin.js) -> configured -> rate limit (HMAC-keyed, no raw IP, every post counts) -> read the
// body -> hidden field -> field checks -> Turnstile -> save -> confirmation email. Nothing about the visitor is stored (no IP, user agent or
// referrer): the IP and user agent are only hashed for the rate limit. The confirmation email is sent only when an address was given and
// BREVO_API_KEY is set; it can never change the answer.

import { requestIsOurs } from './origin.js';
import { rateLimit } from './ratelimit.js';
import { visitor } from './visitor.js';
import { verifyTurnstile } from './turnstile.js';
import { sendFormConfirmation, sendRequestNotice, sendSubmissionNotice } from './email.js';
import { CONTACT_EMAIL } from './footer.js';

// Where a submission goes when the database can't save it (the address on the submit page)
export const LAUNCH_EMAIL = 'launch@openorbia.com';
export const SAVED_BY_EMAIL = "Thanks, we got it. Our database is busy right now, so your submission came to our inbox by email instead: there's nothing to resend. We reply within 2 days.";
import { nextOpenLaunchDate } from './makers.js';
import { launchOpensAt, assetDeadlineAt, weekdayLabel, dayLabelLong } from './time.js';
import { weekSlots, bookedCounts, openSlot, readyOnly, weekNumber, SLOTS_PER_WEEK, READY_RESERVED } from './slots.js';
import { statusUrl } from './submit-status.js';

// What happens next for a submitted tool, with the real dates (worked out from the launch clock, so they never go stale). Never a promise:
// the tool is only listed after the founder checks it against its official docs.
export function submitMessage(now = Date.now(), saved = {}) {
  const base = "Thanks, we got your tool. It isn't approved yet: we check every tool against its official docs, and we'll reply to the email you gave within 2 days.";
  if (saved.week) {
    return `${base} You picked Launch Week ${weekNumber(saved.week)}, which starts ${dayLabelLong(launchOpensAt(saved.week))}: your slot is held while we check your tool.${saved.token ? ' Follow it on your private status page (the link is also in your confirmation email).' : ''}`;
  }
  const next = nextOpenLaunchDate(now);
  if (!next) return base;
  return `${base} If it passes the check and your launch assets reach us by ${weekdayLabel(assetDeadlineAt(next))}, it can launch in the Launch Week that starts ${dayLabelLong(launchOpensAt(next))}.`;
}

// What the "You're in orbit" screen after a submission shows (public/assets/forms.js draws it): only what the maker just sent us, the week
// they picked (with the slots left after theirs) and its dates. Nothing here is new to them, and nothing about anyone else.
export function submitReceipt({ v, saved = {}, now = Date.now(), slots = [] }) {
  const week = saved.week || '';
  const slot = week ? slots.find(s => s.date === week) : null;
  const next = week ? '' : nextOpenLaunchDate(now);
  const plain = ms => dayLabelLong(ms).replace(/, \d{4}$/, '');
  return {
    tool: v.tool_name || '',
    line: v.description || '',
    email: v.email || '',
    week: week ? { n: weekNumber(week), range: slot ? slot.label : '', left: slot ? slot.left : null, total: SLOTS_PER_WEEK, opens: plain(launchOpensAt(week)), assets: weekdayLabel(assetDeadlineAt(week)) } : null,
    next: next ? { n: weekNumber(next), opens: plain(launchOpensAt(next)) } : null,
    badge: !!v.badge_url,
    status: !!saved.token,
    share: week ? bookingPost(v.tool_name || '', weekNumber(week), plain(launchOpensAt(week))) : '',
  };
}

// The share kit at booking (2026-12-30): a post the maker can share right away, so their followers know the launch date. It invites
// people to look; it never asks for votes (the maker kit's wording rules, test/launch-kit.test.js).
export const BOOKING_LINK = 'https://www.openorbia.com/launches/';
export const bookingPost = (tool, week, opens) =>
  `${tool} launches on OpenOrbia in Launch Week ${week}, ${opens}. OpenOrbia lists free AI tools, with every free plan checked against the official docs. See what's launching: ${BOOKING_LINK}`;

export const FORM_LIMIT = { max: 5, windowSeconds: 3600 };      // 5 posts an hour per visitor on each form
const MAX_BODY_CHARS = 8192;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

export const CATEGORIES = { biz: 'Small businesses', job: 'Job seekers', sec: 'Security teams', dev: 'Developers', other: 'Something else' };
export const SETUPS = { browser: 'In the browser, nothing to install', desktop: 'Desktop app', selfhost: 'Install or self-host', other: 'Something else' };
export const CARD = { no: 'No card needed', yes: 'Card required', unknown: 'Not sure' };
export const PAID = { none: 'None', optional: 'Optional', required: 'Required' };
// Is the free part open source, or a real free plan? The first of the three quick taps on /submit/
export const FREE_KIND = { open_source: 'Open source', free_plan: 'A real free plan' };
export const AUDIENCES = { biz: 'Small businesses', job: 'Job seekers', sec: 'Security teams', other: 'Someone else' };

// Field limits shared with the pages (maxlength on the inputs)
export const LIMITS = { tool_name: 80, url: 300, maker_name: 80, email: 254, license: 60, free_tier: 300, paid_deps: 300, assets_link: 300, pricing_url: 300, catch_note: 160, description: 160, image_url: 300, badge_url: 300, maker_story: 600, task: 300, referred_by: 80 };

const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8', ...extra } });
const fail = (status, code, error, extra) => json(status, { ok: false, code, error }, extra);

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g;
const text = v => (typeof v === 'string' ? v.replace(CONTROL, '').trim() : '');
const own = (table, key) => typeof key === 'string' && Object.hasOwn(table, key);

function httpsUrl(value) {
  try { const u = new URL(value); return u.protocol === 'https:' && u.hostname.includes('.') ? u.toString() : null; } catch { return null; }
}

// Each check returns { value } or { error: 'field', message }. The messages say what to fix.
function need(body, field, label, max) {
  const v = text(body[field]);
  if (!v) return { error: field, message: `${label} is required.` };
  if (v.length > max) return { error: field, message: `${label} must be ${max} characters or fewer (it is ${v.length}).` };
  return { value: v };
}

// Optional text: empty, or within its limit
function maybe(body, field, label) {
  const v = text(body[field]);
  if (v.length > LIMITS[field]) return { error: field, message: `${label} must be ${LIMITS[field]} characters or fewer (it is ${v.length}).` };
  return { value: v };
}

// Required: the tool's name and link, the three quick taps (open source or free plan, card, paid service), and the maker's name and email.
// Everything else is optional, because the paste-a-link step fills some of it in and the founder checks every fact against the official
// docs before anything is listed.
export function checkSubmission(body) {
  const out = {};
  for (const [field, label] of [['tool_name', 'Tool name'], ['maker_name', 'Your name']]) {
    const r = need(body, field, label, LIMITS[field]);
    if (r.error) return r;
    out[field] = r.value;
  }
  const url = need(body, 'url', 'The repo or website', LIMITS.url);
  if (url.error) return url;
  if (!httpsUrl(url.value)) return { error: 'url', message: 'The repo or website must be a full link starting with https://.' };
  out.url = httpsUrl(url.value);
  const email = need(body, 'email', 'Your email', LIMITS.email);
  if (email.error) return email;
  if (!EMAIL_RE.test(email.value)) return { error: 'email', message: 'Enter a valid email address.' };
  out.email = email.value.toLowerCase();
  for (const [field, table, label] of [['free_kind', FREE_KIND, 'whether it is open source or has a real free plan'], ['card_required', CARD, 'whether a card is required'], ['paid_level', PAID, 'whether it needs a paid service']]) {
    if (!own(table, body[field])) return { error: field, message: `Choose ${label}.` };
    out[field] = body[field];
  }
  for (const [field, table, label] of [['category', CATEGORIES, 'a category'], ['setup', SETUPS, 'how it is set up']]) {
    const v = body[field] === undefined || body[field] === null ? '' : body[field];
    if (v !== '' && !own(table, v)) return { error: field, message: `Choose ${label}, or leave it empty.` };
    out[field] = v;
  }
  for (const [field, label] of [['license', 'License'], ['free_tier', "What's free"], ['description', 'The one-line description']]) {
    const r = maybe(body, field, label);
    if (r.error) return r;
    out[field] = r.value;
  }
  const deps = text(body.paid_deps);
  if (deps.length > LIMITS.paid_deps) return { error: 'paid_deps', message: `Paid dependencies must be ${LIMITS.paid_deps} characters or fewer (it is ${deps.length}).` };
  if (out.paid_level !== 'none' && !deps) return { error: 'paid_deps', message: 'Say which paid service it needs, or choose "None".' };
  out.paid_deps = deps;
  for (const [field, label] of [['assets_link', 'The assets link'], ['image_url', 'The image link'], ['pricing_url', 'The pricing page']]) {
    const v = text(body[field]);
    if (v && (v.length > LIMITS[field] || !httpsUrl(v))) return { error: field, message: `${label} must be a full link starting with https:// (or leave it empty).` };
    out[field] = v ? httpsUrl(v) : '';
  }
  const catchNote = text(body.catch_note);
  if (catchNote.length > LIMITS.catch_note) return { error: 'catch_note', message: `Please keep the catch to ${LIMITS.catch_note} characters (it is ${catchNote.length}).` };
  out.catch_note = catchNote;
  // Maker referrals (2026-12-30): the name of the OpenOrbia launch whose maker sent them; that maker's next launch is reviewed first
  const ref = text(body.referred_by);
  if (ref.length > LIMITS.referred_by) return { error: 'referred_by', message: `Please keep the referral to ${LIMITS.referred_by} characters (it is ${ref.length}).` };
  out.referred_by = ref;
  // The Launch Week the maker picked (optional): a Monday; whether it still has room is checked when it is saved (lib/slots.js)
  const week = text(body.week_date);
  if (week && !/^\d{4}-\d{2}-\d{2}$/.test(week)) return { error: 'week_date', message: 'Pick a Launch Week from the list.' };
  out.week_date = week;
  const badge = text(body.badge_url);
  if (badge && (badge.length > LIMITS.badge_url || !httpsUrl(badge))) return { error: 'badge_url', message: 'The badge page must be a full link starting with https:// (or leave it empty).' };
  out.badge_url = badge ? httpsUrl(badge) : '';
  const story = text(body.maker_story);
  if (story.length > LIMITS.maker_story) return { error: 'maker_story', message: `Please keep your story to ${LIMITS.maker_story} characters.` };
  out.maker_story = story;
  // the maker asked for launch emails (when it goes live, the final results): unticked unless they tick it
  out.updates_ok = body.updates_ok === true;
  return { value: out };
}

export function checkRequest(body) {
  const out = {};
  const task = need(body, 'task', 'What you want to do', LIMITS.task);
  if (task.error) return task;
  // A "Stuck?" question arrives with the step already written in (lib/stuck-help.js, stuckTask) and ends "What happened:". Sent
  // as it is, it says nothing about the problem, so ask for the missing part instead of sending an empty question.
  if (/What happened:$/.test(task.value)) return { error: 'task', message: 'Tell us what happened after "What happened:", so we can help.' };
  out.task = task.value;
  if (!own(AUDIENCES, body.audience)) return { error: 'audience', message: 'Choose who it is for.' };
  out.audience = body.audience;
  for (const f of ['no_install', 'no_card', 'runs_locally']) out[f] = body[f] === true || body[f] === 'on' || body[f] === '1' ? 1 : 0;
  const email = text(body.email);
  if (email && (email.length > LIMITS.email || !EMAIL_RE.test(email))) return { error: 'email', message: 'Enter a valid email address, or leave it empty.' };
  out.email = email.toLowerCase();
  if (body.publish_ok !== 'yes' && body.publish_ok !== 'no') return { error: 'publish_ok', message: 'Say whether we may publish your question.' };
  out.publish_ok = body.publish_ok === 'yes' ? 1 : 0;
  return { value: out };
}

// kind: 'submit' | 'request'. `save(db, values)` inserts the row. -> Response
async function handleForm({ kind, request, env, now = Date.now(), fetchImpl = fetch, waitUntil, check, save }) {
  if (!requestIsOurs(request)) return fail(403, 'forbidden_origin', 'This form can only be sent from openorbia.com.');
  const secret = env.VOTE_SECRET;
  if (!env.DB || typeof secret !== 'string' || !secret || typeof env.TURNSTILE_SECRET_KEY !== 'string' || !env.TURNSTILE_SECRET_KEY) {
    return fail(503, 'not_configured', 'This form is not available right now. Please try again later, or email launch@openorbia.com.');
  }
  try {
    // the rate limit lives in D1 too: if it can't be read, the form still works (Turnstile below still stops bots)
    const limited = await rateLimit(env.DB, secret, { scope: kind, ...FORM_LIMIT }, visitor(request), now).catch(() => null);
    if (limited) return fail(429, 'rate_limited', 'You have sent this form several times in the last hour. Please try again later.', { 'retry-after': String(limited.wait) });

    const type = (request.headers.get('content-type') || '').toLowerCase();
    if (!type.startsWith('application/json')) return fail(415, 'unsupported_media_type', 'Send the form as JSON.');
    const raw = await request.text();
    if (raw.length > MAX_BODY_CHARS) return fail(400, 'bad_request', 'That request is too large.');
    let body;
    try { body = JSON.parse(raw); } catch { return fail(400, 'bad_request', 'That request could not be read.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_request', 'That request could not be read.');

    // Bots fill the hidden field: say thanks and save nothing
    if (text(body.company)) return json(200, { ok: true, message: 'Thanks, we got it.' });

    const checked = check(body);
    if (checked.error) return json(400, { ok: false, code: 'invalid', field: checked.error, error: checked.message }, {});

    const human = await verifyTurnstile({ secret: env.TURNSTILE_SECRET_KEY, token: body.turnstile, fetchImpl });
    if (human === 'failed') return fail(400, 'turnstile_failed', "We couldn't confirm you're human. Please run the check again and send the form once more. If it keeps failing (some privacy browsers and VPNs block it), email us at launch@openorbia.com instead.");
    if (human === 'unavailable') return fail(503, 'turnstile_unavailable', "We couldn't reach the verification service. Please try again in a minute, or email us at launch@openorbia.com.");

    let saved;
    try {
      saved = (await save(env.DB, checked.value, now)) || {};
    } catch (e) {
      // The database can't save it (an outage, or the free plan's daily limit): a submission is emailed to the launch inbox instead
      if (kind !== 'submit' || !(await sendSubmissionNotice({ apiKey: env.BREVO_API_KEY, to: LAUNCH_EMAIL, value: checked.value, fetchImpl }))) throw e;
      const to = checked.value.email;
      if (to) await (typeof waitUntil === 'function' ? waitUntil : t => t)(sendFormConfirmation({ apiKey: env.BREVO_API_KEY, to, kind, name: checked.value.tool_name, fetchImpl }));
      return json(200, { ok: true, saved_by: 'email', message: SAVED_BY_EMAIL });
    }
    if (saved.error) return json(saved.code === 'week_required' ? 400 : 409, { ok: false, code: saved.code || 'week_full', field: saved.field, error: saved.error }, {});
    const status = saved.token ? statusUrl(saved.token) : '';
    const later = task => (typeof waitUntil === 'function' ? waitUntil(task) : task);
    const to = checked.value.email;
    if (to) await later(sendFormConfirmation({ apiKey: env.BREVO_API_KEY, to, kind, name: kind === 'submit' ? checked.value.tool_name : checked.value.task, statusUrl: status, fetchImpl }));
    // A question ("Find my free setup", or "Stuck?" from a tool page) also goes to OpenOrbia's inbox, to be answered by hand
    if (kind === 'request') await later(sendRequestNotice({ apiKey: env.BREVO_API_KEY, to: CONTACT_EMAIL, value: checked.value, audience: AUDIENCES[checked.value.audience], fetchImpl }));
    const receipt = kind === 'submit' ? submitReceipt({ v: checked.value, saved, now, slots: saved.week ? weekSlots({ now, booked: await bookedCounts(env.DB) }) : [] }) : null;
    // A tool submission is emailed to the launch inbox too, with the Launch Week the maker picked (the founder's request, 2026-12-27)
    if (receipt) {
      const week = receipt.week ? `Week ${receipt.week.n} (${receipt.week.opens}${receipt.week.range ? `, ${receipt.week.range}` : ''})` : '';
      await later(sendSubmissionNotice({ apiKey: env.BREVO_API_KEY, to: LAUNCH_EMAIL, value: checked.value, saved: true, week, fetchImpl }));
    }
    return json(200, {
      ok: true,
      message: kind === 'submit'
        ? submitMessage(now, saved)
        : 'Thanks, we got your request. We look for a free setup that fits, and write back if you left an email.',
      ...(status ? { status_url: status } : {}),
      ...(receipt ? { receipt } : {}),
    });
  } catch {
    return fail(500, 'server_error', 'Something went wrong on our side. Please try again, or email launch@openorbia.com.');
  }
}

// The submissions columns free_kind, description and image_url come from a migration (lib/migrations.js), and migrations are run by hand.
// If the code is deployed before `npm run db:migrate:remote`, the full insert fails with "no column named ..."; the submission is then saved
// with the older columns, so it is never lost. The open source / free plan answer is kept at the front of "what's free"; the description and
// image link are not stored until the migration has run.
const MISSING_COLUMN = /no (such )?column|has no column named/i;
const LEGACY_SQL = 'INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level, paid_deps, assets_link, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';

// A random, unguessable id for the private status link (18 bytes, base64url): it is the only key to the status page
export function newStatusToken() {
  const b = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// -> { token, week } when saved; { error, field } when the picked week has no room left (nothing is saved then)
// The pricing page, the catch and who referred the maker are kept with "what's free" (the reviewer reads them together), so no new column or migration is needed
export const withFacts = v => {
  const extra = [v.pricing_url && `Pricing page: ${v.pricing_url}`, v.catch_note && `Catch: ${v.catch_note}`, v.referred_by && `Referred by: ${v.referred_by}`].filter(Boolean);
  return extra.length ? { ...v, free_tier: [v.free_tier, ...extra].filter(Boolean).join('\n') } : v;
};

export async function saveSubmission(db, input, now = Date.now()) {
  const v = withFacts(input);
  let week = '';
  const slots = weekSlots({ now, booked: await bookedCounts(db) });
  if (v.week_date) {
    const slot = openSlot(slots, v.week_date, !!v.assets_link);
    if (!slot) {
      const reserved = slots.find(s => s.date === v.week_date && readyOnly(s));
      return reserved
        ? { error: `That week's last ${READY_RESERVED} slots are for ready launches. Add your assets link (a folder with your logo and screenshots) below, or pick another week.`, field: 'week_date' }
        : { error: 'That Launch Week is full or no longer open. Please pick another week.', field: 'week_date' };
    }
    week = slot.date;
  } else if (slots.some(s => !s.full)) {
    // a maker picks their own week (no "let OpenOrbia pick"); only when every listed week is full does a tool join the queue
    return { error: 'Please pick a Launch Week.', field: 'week_date', code: 'week_required' };
  }
  const token = newStatusToken();
  try {
    await db.prepare(
      'INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level, paid_deps, assets_link, status, free_kind, description, image_url, week_date, status_token, badge_url, maker_story) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(v.tool_name, v.url, v.maker_name, v.email, v.category, v.license, v.free_tier, v.card_required, v.setup, v.paid_level, v.paid_deps, v.assets_link, 'new', v.free_kind, v.description, v.image_url, week, token, v.badge_url || '', v.maker_story || '').run();
    // set apart from the insert, so a database without the column (before its migration) still saves everything else
    if (v.updates_ok) { try { await db.prepare('UPDATE submissions SET updates_ok = 1 WHERE status_token = ?').bind(token).run(); } catch { /* not migrated yet */ } }
    return { token, week };
  } catch (e) {
    if (!MISSING_COLUMN.test(String(e && e.message))) throw e;
  }
  // Before the launch-slot migration: saved without the week, the status link and the badge page (the founder still sees the tool)
  await legacySave(db, v);
  return {};
}

async function legacySave(db, v) {
  try {
    return await db.prepare(
      'INSERT INTO submissions (tool_name, url, maker_name, email, category, license, free_tier, card_required, setup, paid_level, paid_deps, assets_link, status, free_kind, description, image_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(v.tool_name, v.url, v.maker_name, v.email, v.category, v.license, v.free_tier, v.card_required, v.setup, v.paid_level, v.paid_deps, v.assets_link, 'new', v.free_kind, v.description, v.image_url).run();
  } catch (e) {
    if (!MISSING_COLUMN.test(String(e && e.message))) throw e;
    const kind = FREE_KIND[v.free_kind] || '';
    const freeTier = (kind ? (v.free_tier ? `${kind}: ${v.free_tier}` : kind) : v.free_tier).slice(0, LIMITS.free_tier + 20);
    return db.prepare(LEGACY_SQL)
      .bind(v.tool_name, v.url, v.maker_name, v.email, v.category, v.license, freeTier, v.card_required, v.setup, v.paid_level, v.paid_deps, v.assets_link, 'new').run();
  }
}

export const handleSubmit = ctx => handleForm({ ...ctx, kind: 'submit', check: checkSubmission, save: saveSubmission });

export const handleRequest = ctx => handleForm({
  ...ctx, kind: 'request', check: checkRequest,
  save: (db, v) => db.prepare(
    'INSERT INTO requests (task, audience, no_install, no_card, runs_locally, email, publish_ok, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(v.task, v.audience, v.no_install, v.no_card, v.runs_locally, v.email, v.publish_ok, 'new').run(),
});
