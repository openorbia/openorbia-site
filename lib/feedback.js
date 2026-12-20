// "Did this work for you?" on every tool page: one tap, "Got it working" or "Got stuck", and an optional short note.
//
//   feedbackCard(tool)              the card on /tool/<slug>/ (hidden until public/assets/did-this-work.js shows it, so a page without
//                                   JavaScript never shows buttons that do nothing)
//   handleFeedbackPost(ctx)         POST /api/feedback  { slug, outcome: 'worked' | 'stuck', note?, company? }
//   handleFeedbackGet(ctx)          GET  /api/feedback?slug=<slug>  -> { worked, stuck, notes: [{ outcome, note, date }] }
//
// No account and no email. One answer per visitor per tool: the row's key is an HMAC of the network address and browser with the
// server secret and the slug (lib/visitor.js), so neither is stored, and answering again changes the answer instead of adding one.
// Spam checks, like the other forms (lib/forms.js): the request must come from openorbia.com, a rate limit per visitor, a hidden field
// that only bots fill, and a short note. No Turnstile: a one-tap answer can't ask for a check first, and a note is never shown until an
// admin approves it at /admin/#feedback (lib/admin-api.js). The count shows only from MIN_SHOWN answers, so one or two can't make a
// claim on the page.
//
// The table comes from a migration (lib/migrations.js), run by hand. Until `npm run db:migrate:remote` has run, POST answers 503 and
// GET answers zeros, so the tool pages keep working.

import { esc } from './html.js';
import { asset } from './asset-versions.js';
import { requestIsOurs } from './origin.js';
import { rateLimit } from './ratelimit.js';
import { hmacHex, visitor } from './visitor.js';
import { toolBySlug } from '../public/assets/tools.js';

export const NOTE_MAX = 280;
export const MIN_SHOWN = 3;                               // fewer "got it working" answers than this, and the page shows no count
export const NOTES_SHOWN = 5;                             // approved notes on a tool page, newest first
export const FEEDBACK_LIMIT = { max: 20, windowSeconds: 3600 };   // answers per visitor per hour, across all tools
const MAX_BODY_CHARS = 2000;
const OUTCOMES = new Set(['worked', 'stuck']);
const NO_TABLE = /no such table/i;

const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff' };
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'cache-control': 'no-store', ...extra } });
const fail = (status, code, error, extra) => json(status, { ok: false, code, error }, extra);

export const feedbackHash = (secret, slug, who) => hmacHex(secret, `feedback\n${slug}\n${who.ip}\n${who.ua}`);

// One line of plain text: control characters and runs of spaces become one space. -> string, or null when it is too long
export function cleanNote(v) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > NOTE_MAX ? null : s;
}

export function feedbackCard(tool) {
  const name = esc(tool.name);
  return `<section class="didwork" data-feedback="${esc(tool.slug)}" aria-labelledby="didwork-h" hidden>
      <h2 id="didwork-h">Did this work for you?</h2>
      <p class="didwork-count" data-feedback-count hidden></p>
      <div class="didwork-btns" role="group" aria-label="Did ${name} work for you?">
        <button class="btn ghost" type="button" data-outcome="worked" aria-pressed="false">Got it working</button>
        <button class="btn ghost" type="button" data-outcome="stuck" aria-pressed="false">Got stuck</button>
      </div>
      <form class="didwork-note" data-feedback-note hidden>
        <label for="didwork-text">Anything others should know? <span>Optional. Shown here only after we read it. No email or links needed.</span></label>
        <textarea id="didwork-text" name="note" maxlength="${NOTE_MAX}" rows="3"></textarea>
        <div class="hp" aria-hidden="true"><label for="didwork-co">Company</label><input id="didwork-co" name="company" tabindex="-1" autocomplete="off"></div>
        <button class="btn pri" type="submit">Send note</button>
      </form>
      <p class="didwork-msg" data-feedback-msg role="status" aria-live="polite"></p>
      <ul class="didwork-notes" data-feedback-notes hidden></ul>
    </section>
<script src="${asset('did-this-work.js')}" defer></script>`;
}

// POST /api/feedback
export async function handleFeedbackPost({ request, env, now = Date.now() }) {
  if (!requestIsOurs(request)) return fail(403, 'forbidden_origin', 'This can only be sent from openorbia.com.');
  const secret = env.VOTE_SECRET;
  if (!env.DB || typeof secret !== 'string' || !secret) return fail(503, 'not_configured', 'This is not available right now. Please try again later.');
  try {
    const limited = await rateLimit(env.DB, secret, { scope: 'feedback', ...FEEDBACK_LIMIT }, visitor(request), now);
    if (limited) return fail(429, 'rate_limited', 'You have answered many times in the last hour. Please try again later.', { 'retry-after': String(limited.wait) });

    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return fail(415, 'unsupported_media_type', 'Send JSON.');
    const raw = await request.text();
    if (raw.length > MAX_BODY_CHARS) return fail(400, 'bad_request', 'That request is too large.');
    let body;
    try { body = JSON.parse(raw); } catch { return fail(400, 'bad_request', 'That request could not be read.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_request', 'That request could not be read.');

    // Bots fill the hidden field: say thanks and save nothing
    if (typeof body.company === 'string' && body.company.trim()) return json(200, { ok: true });

    const slug = typeof body.slug === 'string' ? body.slug : '';
    if (!toolBySlug(slug)) return fail(400, 'invalid', 'That tool is not listed.');
    if (!OUTCOMES.has(body.outcome)) return fail(400, 'invalid', 'Choose "Got it working" or "Got stuck".');
    const note = cleanNote(body.note);
    if (note === null) return fail(400, 'invalid', `Keep the note under ${NOTE_MAX} characters.`);

    const key = await feedbackHash(secret, slug, visitor(request));
    const at = new Date(now).toISOString();
    // A new or changed note waits for an admin again; changing only the answer keeps the note and its approval
    await env.DB.prepare(`INSERT INTO tool_feedback (slug, visitor_hash, outcome, note, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'new', ?, ?)
      ON CONFLICT(slug, visitor_hash) DO UPDATE SET outcome = excluded.outcome,
        status = CASE WHEN excluded.note <> '' AND excluded.note <> tool_feedback.note THEN 'new' ELSE tool_feedback.status END,
        note = CASE WHEN excluded.note <> '' THEN excluded.note ELSE tool_feedback.note END,
        updated_at = excluded.updated_at`).bind(slug, key, body.outcome, note, at, at).run();
    return json(200, { ok: true, ...(await counts(env.DB, slug)) });
  } catch (e) {
    if (NO_TABLE.test(String(e && e.message))) return fail(503, 'not_configured', 'This is not available right now. Please try again later.');
    return fail(500, 'server_error', 'Something went wrong on our side. Please try again.');
  }
}

async function counts(db, slug) {
  const row = await db.prepare("SELECT SUM(outcome = 'worked') AS worked, SUM(outcome = 'stuck') AS stuck FROM tool_feedback WHERE slug = ?").bind(slug).first();
  return { worked: Number(row?.worked) || 0, stuck: Number(row?.stuck) || 0 };
}

// GET /api/feedback?slug=<slug>: the counts and the approved notes. Cached for a few minutes, like the tool page itself.
export async function handleFeedbackGet({ request, env }) {
  const slug = new URL(request.url).searchParams.get('slug') || '';
  if (!toolBySlug(slug)) return fail(404, 'not_found', 'That tool is not listed.');
  const empty = { ok: true, worked: 0, stuck: 0, notes: [] };
  if (!env.DB) return json(200, empty);
  try {
    const { results } = await env.DB.prepare(`SELECT outcome, note, substr(updated_at, 1, 10) AS date FROM tool_feedback
      WHERE slug = ? AND status = 'approved' AND note <> '' ORDER BY updated_at DESC LIMIT ?`).bind(slug, NOTES_SHOWN).all();
    return json(200, { ok: true, ...(await counts(env.DB, slug)), notes: results }, { 'cache-control': 'public, max-age=120' });
  } catch (e) {
    if (NO_TABLE.test(String(e && e.message))) return json(200, empty);
    return fail(500, 'server_error', 'Something went wrong on our side.');
  }
}
