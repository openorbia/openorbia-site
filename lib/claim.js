// /claim/<slug>/: a maker claims their tool's page by linking to it from the tool's own site or README (the "Listed on OpenOrbia"
// badge, or any plain link to https://www.openorbia.com/tool/<slug>/). Borrowed from SaaSHub's verified listings.
//
// How it is checked: POST /api/claim. The server reads only the addresses already on the listing (public/assets/tools.js): the tool's
// website, and its README on GitHub (raw.githubusercontent.com, then the GitHub API). Never an address the visitor sends. When one of
// them links to the tool's own OpenOrbia page, the claim is saved as verified and the tool page shows "Verified maker". The maker's
// email is kept for us only (never shown); a note ("what should we change?") reaches the founder in Admin > Claims, where a claim
// can be revoked. Nothing on the listing changes by itself: edits are made by hand after checking the docs, like every fact.

import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
const SITE = 'https://www.openorbia.com';
import { toolBySlug } from '../public/assets/tools.js';
import { verifiedFree } from './verified-free.js';
import { makerBadge } from './embed.js';
import { requestIsOurs } from './origin.js';
import { rateLimit } from './ratelimit.js';
import { visitor } from './visitor.js';
import { verifyTurnstile } from './turnstile.js';

export const CLAIM_LIMITS = { email: 254, note: 500 };
export const CLAIM_RATE = { max: 6, windowSeconds: 3600 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const MAX_PAGE_BYTES = 1_500_000;
const TIMEOUT_MS = 8000;
const UA = 'OpenOrbiaClaimCheck/1.0 (+https://www.openorbia.com/how-we-check/)';

export const toolPageUrl = slug => `${SITE}/tool/${slug}/`;
export const claimPath = slug => `/claim/${slug}/`;

// The badges a maker can paste. Every listed tool gets "Listed on OpenOrbia"; a tool on the Verified Free list may use that badge too.
export function claimBadges(tool, now = Date.now()) {
  const url = toolPageUrl(tool.slug);
  const listed = ['dark', 'light'].map(v => ({
    key: `listed-${v}`, title: `Listed on OpenOrbia (${v})`, file: `listed-${v}.svg`, width: 200, height: 48, alt: 'Listed on OpenOrbia',
    html: `<a href="${url}"><img src="${SITE}/badge/listed-${v}.svg" alt="Listed on OpenOrbia" width="200" height="48"></a>`,
    markdown: `[![Listed on OpenOrbia](${SITE}/badge/listed-${v}.svg)](${url})`,
  }));
  if (!verifiedFree(tool, now).ok) return listed;
  return [...listed, {
    key: 'verified-free', title: 'Verified Free', file: 'verified-free.svg', width: 220, height: 48, alt: 'Verified Free on OpenOrbia',
    html: makerBadge(tool.slug), markdown: `[![Verified Free on OpenOrbia](${SITE}/badge/verified-free.svg)](${url})`,
  }];
}

// Where we look: the website, then the README (any common name), all from the listing itself
export function claimTargets(tool) {
  const out = [];
  if (tool.website && /^https:\/\//.test(tool.website)) out.push({ kind: 'site', url: tool.website });
  if (tool.repo && /^[\w.-]+\/[\w.-]+$/.test(tool.repo)) {
    for (const name of ['README.md', 'readme.md', 'README.MD', 'README']) out.push({ kind: 'readme', url: `https://raw.githubusercontent.com/${tool.repo}/HEAD/${name}` });
    out.push({ kind: 'readme', url: `https://api.github.com/repos/${tool.repo}/readme`, api: true });
  }
  return out;
}

// Does this text link to the tool's own OpenOrbia page? (www or not, http or https, with or without the last slash)
export function linksToTool(text, slug) {
  const s = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`https?://(?:www\\.)?openorbia\\.com/tool/${s}(?:/|["'\\s)<>#?]|$)`, 'i').test(String(text || ''));
}

async function readCapped(res) {
  const reader = res.body && res.body.getReader ? res.body.getReader() : null;
  if (!reader) return (await res.text()).slice(0, MAX_PAGE_BYTES);
  const dec = new TextDecoder();
  let out = '', size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength; out += dec.decode(value, { stream: true });
    if (size >= MAX_PAGE_BYTES) { reader.cancel().catch(() => {}); break; }
  }
  return out;
}

// -> { found: true, where } or { found: false, looked: [where we looked] }
export async function findBadge(tool, fetchImpl = fetch) {
  const looked = [];
  let readmeFound = false;
  for (const t of claimTargets(tool)) {
    if (t.kind === 'readme' && readmeFound) continue;
    try {
      const res = await fetchImpl(t.url, { redirect: 'follow', headers: { 'user-agent': UA, accept: t.api ? 'application/vnd.github.raw' : 'text/html,text/plain,*/*;q=0.8' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) continue;
      if (t.kind === 'readme') readmeFound = true;
      const text = await readCapped(res);
      const where = t.kind === 'site' ? t.url : `https://github.com/${tool.repo}#readme`;
      if (linksToTool(text, tool.slug)) return { found: true, where };
      looked.push(where);
    } catch { /* unreachable this time: say where we looked */ }
  }
  return { found: false, looked: [...new Set(looked.length ? looked : claimTargets(tool).filter(t => !t.api).slice(0, 2).map(t => (t.kind === 'site' ? t.url : `https://github.com/${tool.repo}#readme`)))] };
}

// ---- the page ----

const snippet = (label, text, id) => `<div class="mk-snip"><span class="mk-snip-l" id="${id}">${esc(label)}</span><pre class="mk-code" aria-labelledby="${id}" tabindex="0"><code>${esc(text)}</code></pre><button class="copy" type="button" data-copy="${esc(text)}" data-copied="Copied">Copy</button></div>`;

export function renderClaim(tool, { siteKey = '', verified = false, now = Date.now() } = {}) {
  const where = [tool.website ? `your website (${tool.website.replace(/^https:\/\//, '').replace(/\/$/, '')})` : '', tool.repo ? `your GitHub README (${tool.repo})` : ''].filter(Boolean).join(' or ');
  const badges = claimBadges(tool, now).map((b, i) => `<li class="mk-badge"><h3>${esc(b.title)}</h3><div class="${b.key.endsWith('light') ? 'mk-panel-light' : 'mk-panel-dark'}"><img src="/badge/${esc(b.file)}" alt="${esc(b.alt)} badge" width="${b.width}" height="${b.height}"></div>${snippet('Markdown (README)', b.markdown, `cb-${i}-md`)}${snippet('HTML (website)', b.html, `cb-${i}-html`)}</li>`).join('');
  const form = siteKey
    ? `<form class="form" id="form" data-kind="claim" action="/api/claim" method="post" novalidate>
    <input type="hidden" name="slug" value="${esc(tool.slug)}">
    <div class="ff"><label for="email">Your email<span class="ff-req" aria-hidden="true"> *</span></label><input id="email" name="email" type="email" maxlength="${CLAIM_LIMITS.email}" required autocomplete="email" aria-describedby="email-hint"><p class="ff-hint" id="email-hint">So we can reach you about your listing. Never shown on the site.</p><p class="ff-err" id="email-err" role="alert" hidden></p></div>
    <div class="ff"><label for="note">What should we change on your listing? (optional)</label><textarea id="note" name="note" rows="4" maxlength="${CLAIM_LIMITS.note}"></textarea><p class="ff-hint">A wrong fact, a new free tier, a new logo link. We check every change against your official docs before it goes live.</p><p class="ff-err" id="note-err" role="alert" hidden></p></div>
    <div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div>
    <div class="cf-turnstile" data-sitekey="${esc(siteKey)}" data-theme="dark"></div><script src="${asset('turnstile.js')}" defer></script>
    <div class="form-actions"><button class="btn pri" type="submit" id="form-btn">Check my badge</button></div>
    <p class="form-msg" id="form-msg" role="status" aria-live="polite"></p>
    <noscript><p class="form-msg err">This form needs JavaScript for its spam check. You can email launch@openorbia.com instead.</p></noscript>
  </form>`
    : '<p class="form-msg err">Claiming is not switched on yet. Please email <a href="mailto:launch@openorbia.com">launch@openorbia.com</a>.</p>';

  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/tools/">Tools</a><span aria-hidden="true">/</span><a href="/tool/${esc(tool.slug)}/">${esc(tool.name)}</a><span aria-hidden="true">/</span><span>Claim</span></nav>
<div class="mk kit">
  <section class="mk-hero" aria-labelledby="claim-h">
    <span class="badge"><i></i>${verified ? 'Verified maker ✓' : 'For makers'}</span>
    <h1 id="claim-h">Claim <em>${esc(tool.name)}</em>.</h1>
    <p class="mk-note">Built ${esc(tool.name)}? Link to its OpenOrbia page from ${esc(where || 'your site')}, then press <b>Check my badge</b>. Your page gets a <b>Verified maker ✓</b>, and you can send us changes to your listing. Free, always.</p>
    ${verified ? '<p class="mk-note claim-done">This tool is already claimed and verified. You can still use the form to send us a change: we check your badge again each time.</p>' : ''}
  </section>
  <section class="mk-sec" aria-labelledby="claim-1-h"><h2 id="claim-1-h">1. Add the badge</h2>
    <p class="mk-note">Paste one into ${esc(where || 'your site')}. A plain link to <code>${esc(toolPageUrl(tool.slug))}</code> works too.</p>
    <ul class="mk-badges">${badges}</ul>
  </section>
  <section class="mk-sec" aria-labelledby="claim-2-h"><h2 id="claim-2-h">2. Check it</h2>
    <p class="mk-note">We look at ${esc(where || 'the addresses on your listing')}, and nowhere else. A README change can take a minute to show on GitHub.</p>
    ${form}
    <p class="mk-note">Claiming is part of the free <a href="/partners/">Transparency Partners</a> program. It never changes a check result: every change is checked against your official docs.</p>
  </section>
</div>
<script src="${asset('launch.js')}" defer></script>
<script src="${asset('forms.js')}" defer></script>`;
  return layout({ title: `Claim ${tool.name} | OpenOrbia`, description: `Makers of ${tool.name}: claim the OpenOrbia listing and get a Verified maker badge.`, path: claimPath(tool.slug), noindex: true, body });
}

const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };

export async function claimPageResponse({ params, env = {} }) {
  const tool = toolBySlug(String(params?.slug ?? '').replace(/\/+$/, ''));
  if (!tool) return new Response(layout({ title: 'Tool not found | OpenOrbia', description: 'This tool is not listed.', path: '/tools/', noindex: true, body: '<section class="lboard-hero"><h1>That tool <em>is not listed</em>.</h1><p><a href="/tools/">See all tools</a> or <a href="/submit/">submit yours</a>.</p></section>' }), { status: 404, headers: HTML });
  const verified = await isVerified(env.DB, tool.slug);
  return new Response(renderClaim(tool, { siteKey: env.TURNSTILE_SITE_KEY || '', verified }), { status: 200, headers: HTML });
}

// ---- the database ----

export async function isVerified(db, slug) {
  if (!db) return false;
  try { return !!(await db.prepare("SELECT 1 AS ok FROM claims WHERE slug = ? AND status = 'verified' LIMIT 1").bind(slug).first()); } catch { return false; }
}

// GET /api/verified: the tools with a verified maker, for the static tool pages (public/assets/maker-tag.js). Kept by the browser and
// Cloudflare for 10 minutes; [] before the migration or without a database.
export async function verifiedResponse({ env = {} } = {}) {
  let slugs = [];
  if (env.DB) {
    try { slugs = ((await env.DB.prepare("SELECT DISTINCT slug FROM claims WHERE status = 'verified' ORDER BY slug").all()).results || []).map(r => r.slug); } catch { slugs = []; }
  }
  return new Response(JSON.stringify({ ok: true, slugs }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=600' } });
}

// ---- POST /api/claim ----

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
const fail = (status, code, error, extra) => json(status, { ok: false, code, error }, extra);
const text = v => (typeof v === 'string' ? v.replace(CONTROL, '').trim() : '');

export function checkClaim(body) {
  const tool = toolBySlug(text(body.slug));
  if (!tool) return { error: 'slug', message: 'That tool is not on OpenOrbia.' };
  const email = text(body.email).toLowerCase();
  if (!email || email.length > CLAIM_LIMITS.email || !EMAIL_RE.test(email)) return { error: 'email', message: 'Please enter a valid email address.' };
  const note = text(body.note);
  if (note.length > CLAIM_LIMITS.note) return { error: 'note', message: `Please keep it to ${CLAIM_LIMITS.note} characters.` };
  return { value: { tool, email, note } };
}

export async function handleClaim({ request, env, now = Date.now(), fetchImpl = fetch }) {
  if (!requestIsOurs(request)) return fail(403, 'forbidden_origin', 'This form can only be sent from openorbia.com.');
  const secret = env.VOTE_SECRET;
  if (!env.DB || typeof secret !== 'string' || !secret || typeof env.TURNSTILE_SECRET_KEY !== 'string' || !env.TURNSTILE_SECRET_KEY) {
    return fail(503, 'not_configured', 'Claiming is not available right now. Please email launch@openorbia.com.');
  }
  try {
    const limited = await rateLimit(env.DB, secret, { scope: 'claim', ...CLAIM_RATE }, visitor(request), now);
    if (limited) return fail(429, 'rate_limited', 'You have tried several times in the last hour. Please try again later.', { 'retry-after': String(limited.wait) });
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return fail(415, 'unsupported_media_type', 'Send the form as JSON.');
    const raw = await request.text();
    if (raw.length > 4096) return fail(400, 'bad_request', 'That request is too large.');
    let body;
    try { body = JSON.parse(raw); } catch { return fail(400, 'bad_request', 'That request could not be read.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_request', 'That request could not be read.');
    if (text(body.company)) return json(200, { ok: true, message: 'Thanks.' });

    const checked = checkClaim(body);
    if (checked.error) return json(400, { ok: false, code: 'invalid', field: checked.error, error: checked.message });
    const human = await verifyTurnstile({ secret: env.TURNSTILE_SECRET_KEY, token: body.turnstile, fetchImpl });
    if (human === 'failed') return fail(400, 'turnstile_failed', "We couldn't confirm you're human. Please run the check again and press the button once more.");
    if (human === 'unavailable') return fail(503, 'turnstile_unavailable', "We couldn't reach the verification service. Please try again in a minute.");

    const { tool, email, note } = checked.value;
    const found = await findBadge(tool, fetchImpl);
    if (!found.found) {
      return json(422, { ok: false, code: 'badge_not_found', error: `We couldn't find a link to ${toolPageUrl(tool.slug)} on ${found.looked.join(' or ') || 'your listed site'}. Add the badge (or a plain link), wait a minute, and try again.` });
    }
    await env.DB.prepare('INSERT INTO claims (slug, email, note, source_url, status) VALUES (?, ?, ?, ?, ?)').bind(tool.slug, email, note, found.where, 'verified').run();
    return json(200, { ok: true, verified: true, where: found.where, message: `Verified: we found your link on ${found.where}. ${tool.name}'s page now shows Verified maker ✓.${note ? ' We got your note and will check the change against your docs.' : ''}` });
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return fail(503, 'not_ready', 'Claiming is being set up. Please try again later, or email launch@openorbia.com.');
    return fail(500, 'server_error', 'Something went wrong on our side. Please try again, or email launch@openorbia.com.');
  }
}
