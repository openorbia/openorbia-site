// Site switches set from the admin dashboard (#site), live within a minute and with no deploy. Stored in the site_settings table,
// one JSON value per key; every change is written to admin_audit_log in the same transaction (lib/admin-api.js).
//
//   announcement  { on, label, text, link }   a bar at the top of every page (public/assets/nav.js reads GET /api/site)
//   switches      { voting, submissions, help, feedback }   false pauses that form: its API answers 503 with a plain message
//   hidden        [{ slug, reason, by, at }]   launches taken off the site at once (lib/launches.js leaves them out)
//
// Each Worker isolate keeps the settings for SETTINGS_TTL_MS, so the free plan's D1 reads stay small; a change therefore reaches
// every visitor within that time. If the table is missing (before the migration) or cannot be read, everything is on and nothing is
// hidden: the site works exactly as it did before the switches existed. Static pages are plain files, so the announcement is added
// in the browser, and a hidden launch stays hidden only on pages the Functions render (every /launch/ and /launches/ page, the
// sitemap, the feeds and the badges).

export const SETTINGS_TTL_MS = 30_000;
export const ANNOUNCE_LABEL_MAX = 24;
export const ANNOUNCE_TEXT_MAX = 160;
export const HIDE_REASON_MIN = 5;
export const HIDE_REASON_MAX = 300;

export const SWITCHES = {
  voting: { label: 'Voting', off: 'Voting is paused for a short while. Please come back and upvote a little later.' },
  submissions: { label: 'Tool submissions', off: 'Submissions are paused for a short while. Please try again later, or email launch@openorbia.com.' },
  help: { label: '"Need help?" messages', off: 'Messages are paused for a short while. Please email hello@openorbia.com instead.' },
  feedback: { label: '"Did this work for you?" notes', off: 'Notes are paused for a short while. Please try again later.' },
};

export const defaults = () => ({
  announcement: { on: false, label: '', text: '', link: '' },
  switches: Object.fromEntries(Object.keys(SWITCHES).map(k => [k, true])),
  hidden: [],
});

const isD1 = db => !!db && db.constructor && db.constructor.name === 'D1Database';
let cache = null;
export const clearSettingsCache = () => { cache = null; };

const parse = s => { try { return JSON.parse(s); } catch { return null; } };
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

// The stored rows -> a complete settings object; anything unreadable falls back to its default
export function fromRows(rows) {
  const s = defaults();
  const meta = {};
  for (const r of Array.isArray(rows) ? rows : []) {
    const v = parse(r && r.value);
    if (r.key === 'announcement' && isObj(v)) s.announcement = { ...s.announcement, ...cleanAnnouncement(v).value };
    else if (r.key === 'switches' && isObj(v)) for (const k of Object.keys(SWITCHES)) { if (typeof v[k] === 'boolean') s.switches[k] = v[k]; }
    else if (r.key === 'hidden' && Array.isArray(v)) s.hidden = v.filter(x => isObj(x) && typeof x.slug === 'string');
    else continue;
    meta[r.key] = { by: r.updated_by || '', at: r.updated_at || '' };
  }
  return { settings: s, meta };
}

// -> { settings, meta, missing }. Never throws.
export async function loadSettings(db, { now = Date.now(), fresh = false } = {}) {
  if (!db) return { ...fromRows([]), missing: true };
  if (!fresh && cache && isD1(db) && now - cache.at >= 0 && now - cache.at < SETTINGS_TTL_MS) return cache.value;
  let value;
  try {
    const { results } = await db.prepare('SELECT key, value, updated_by, updated_at FROM site_settings').all();
    value = { ...fromRows(results), missing: false };
  } catch {
    value = { ...fromRows([]), missing: true };
  }
  if (isD1(db)) cache = { at: now, value };
  return value;
}
export const readSettings = async (db, opts) => (await loadSettings(db, opts)).settings;

export const isHidden = (settings, slug) => !!settings && settings.hidden.some(h => h.slug === slug);

// A link in the bar: a path on this site ("/launches/") or an https URL; '' for none. -> the link, or null when it is not allowed
export function cleanLink(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (/^\/(?!\/)[^\s<>"'\\]*$/.test(s)) return s.slice(0, 300);
  try { const u = new URL(s); return u.protocol === 'https:' && u.hostname.includes('.') && s.length <= 300 ? u.toString() : null; } catch { return null; }
}

const oneLine = v => String(v ?? '').replace(/\s+/g, ' ').trim();

// -> { value, problem }
export function cleanAnnouncement(raw) {
  const r = isObj(raw) ? raw : {};
  const value = { on: r.on === true, label: oneLine(r.label), text: oneLine(r.text), link: cleanLink(r.link) };
  let problem = '';
  if (value.label.length > ANNOUNCE_LABEL_MAX) problem = `The tag must be ${ANNOUNCE_LABEL_MAX} characters or fewer.`;
  else if (value.text.length > ANNOUNCE_TEXT_MAX) problem = `The message must be ${ANNOUNCE_TEXT_MAX} characters or fewer.`;
  else if (value.link === null) problem = 'The link must be a page on this site (starting with /) or an https:// address.';
  else if (value.on && !value.text) problem = 'Write the message before switching the bar on.';
  if (value.link === null) value.link = '';
  return { value, problem };
}

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

// Wraps a form's API handler: while its switch is off, it answers 503 with a plain message, and the handler never runs
export const whenOn = (key, handler) => async ctx => {
  const settings = await readSettings(ctx && ctx.env && ctx.env.DB);
  if (settings.switches[key] === false) {
    return new Response(JSON.stringify({ ok: false, code: `${key}_paused`, error: SWITCHES[key].off }), {
      status: 503, headers: { ...JSON_HEADERS, 'cache-control': 'no-store', 'retry-after': '600' },
    });
  }
  return handler(ctx);
};

// GET /api/site: what the browser needs, and nothing else (no names, no hidden list). Browsers keep it a minute.
export async function siteResponse({ env }) {
  const s = await readSettings(env && env.DB);
  const a = s.announcement;
  const body = {
    ok: true,
    announcement: a.on && a.text ? { label: a.label, text: a.text, link: a.link } : null,
    switches: s.switches,
  };
  return new Response(JSON.stringify(body), { status: 200, headers: { ...JSON_HEADERS, 'cache-control': 'public, max-age=60' } });
}
