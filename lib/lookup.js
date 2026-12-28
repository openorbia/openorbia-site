// POST /api/lookup {url}: the "paste a link" step on /submit/. Given a maker's GitHub repository or website, it answers JSON that the page
// uses to fill in the form: name, one-line description, license, website, GitHub stars, last push, topics and a logo or image.
//
// It also reads the price from the site's own homepage and pricing page (a same-site link, fetched with the same rules) and answers
// pricing: { verdict: free | free_and_paid | paid | unclear, evidence, page }. The form shows it as a guess; a paid-looking tool is pointed
// to launch@openorbia.com. The picture is the site's own social preview image: a real screenshot would need a paid renderer or a third
// party that sees every maker's link, so there is none.
//
// What it gives back is a starting point for the maker to correct, never a checked fact: the submission still goes to the founder, who
// checks every fact against the tool's official docs. Nothing here is stored.
//
// The server fetches a page a stranger named, so it is careful (server-side request forgery):
//   - https only, on port 443, with no user name or password in the link
//   - a host name only: no IP address (IPv4 in any spelling, IPv6), no localhost, no single-label name, no internal or reserved suffix
//     (.local, .internal, .lan, .home.arpa, .test ...), no wildcard-DNS service that points at private addresses (nip.io, sslip.io ...),
//     and not openorbia.com itself. Cloudflare Workers cannot reach private networks either, so a public name that resolves to a private
//     address still fails at the network layer.
//   - at most 3 redirects, each one checked again by the same rules before it is followed
//   - one deadline (5 seconds) for everything, redirects and image included
//   - at most 1 MB read from a page (and 256 KB from an image); the rest is never downloaded
//   - the page is only read as text by the parser below: nothing is executed, rendered or stored. Every value is cut to a length, has its
//     markup and control characters removed, and goes back as JSON (the page script puts it in form fields as plain values).
//   - an image is returned only as a small PNG, JPEG, GIF or WebP (checked by its first bytes; never SVG) in a data: URL, because the
//     site's Content Security Policy allows no images from other hosts
//   - per visitor rate limit (lib/ratelimit.js) and our-pages-only (lib/origin.js), like the forms

import { requestIsOurs } from './origin.js';
import { rateLimit } from './ratelimit.js';
import { visitor } from './visitor.js';
import { findDuplicate } from './duplicates.js';

export const LOOKUP_LIMIT = { max: 20, windowSeconds: 3600 };   // 20 lookups an hour per visitor
export const TIMEOUT_MS = 5000;
export const MAX_PAGE_BYTES = 1024 * 1024;
export const MAX_IMAGE_BYTES = 256 * 1024;
export const MAX_REDIRECTS = 3;
const MAX_URL = 300;
const MAX_BODY_CHARS = 2048;
const UA = 'OpenOrbia-lookup/1.0 (+https://www.openorbia.com/submit/)';
const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-type': 'application/json; charset=utf-8' };

export class LookupError extends Error {
  constructor(code, message, status = 422) { super(message); this.code = code; this.status = status; }
}

// ---- which links may be fetched ----

const BLOCKED_SUFFIX = /(^|\.)(localhost|localdomain|local|internal|intranet|lan|home|corp|private|test|example|invalid|arpa|onion|nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me|openorbia\.com|openorbia\.pages\.dev)$/;
const IPV4ISH = /^[0-9.]+$|^0x/i;

// -> { url: string } or { error: message }. Takes a string (what the maker pasted) or a URL from a redirect.
export function checkTarget(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return { error: 'Paste a link to your GitHub repository or website.' };
  if (raw.length > MAX_URL) return { error: `That link is too long (the limit is ${MAX_URL} characters).` };
  let u;
  try { u = new URL(raw); } catch { return { error: 'That is not a full link. It should start with https://' }; }
  if (u.protocol !== 'https:') return { error: 'Only https:// links can be read.' };
  if (u.username || u.password) return { error: 'Links with a user name or password cannot be read.' };
  if (u.port && u.port !== '443') return { error: 'Only links on the standard https port can be read.' };
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (host.startsWith('[') || IPV4ISH.test(host)) return { error: 'Use the name of the site, not an IP address.' };
  if (!/^[a-z0-9.-]+$/.test(host) || !host.includes('.') || host.split('.').some(p => !p || p.length > 63 || p.startsWith('-') || p.endsWith('-'))) {
    return { error: 'That link does not have a public site name.' };
  }
  if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(host.slice(host.lastIndexOf('.') + 1))) return { error: 'That link does not have a public site name.' };
  if (BLOCKED_SUFFIX.test(host)) return { error: 'That site cannot be read from here: use your public website or repository.' };
  u.hash = '';
  return { url: u.toString() };
}

// ---- fetching, with the limits above ----

// GET with redirects followed by hand, each hop checked. -> { res, url } (the final, checked address)
export async function safeFetch(start, { fetchImpl, signal, accept }) {
  let url = start;
  for (let hop = 0; ; hop++) {
    const t = checkTarget(url);
    if (t.error) throw new LookupError(hop ? 'bad_redirect' : 'invalid_url', hop ? `The link redirects somewhere that cannot be read. ${t.error}` : t.error, hop ? 422 : 400);
    const res = await fetchImpl(t.url, { method: 'GET', redirect: 'manual', signal, headers: { accept, 'user-agent': UA } });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      discard(res);
      const loc = res.headers.get('location');
      if (!loc) throw new LookupError('bad_redirect', 'The link redirects without saying where to.');
      if (hop >= MAX_REDIRECTS) throw new LookupError('too_many_redirects', `The link redirects more than ${MAX_REDIRECTS} times.`);
      try { url = new URL(loc, t.url).toString(); } catch { throw new LookupError('bad_redirect', 'The link redirects to an address that cannot be read.'); }
      continue;
    }
    return { res, url: t.url };
  }
}

// stop downloading a body we do not read (not awaited: the cancel can wait on the network)
function discard(res) { try { const p = res.body && res.body.cancel(); if (p && p.catch) p.catch(() => {}); } catch { /* already closed */ } }

// Reads at most maxBytes of the body, then stops downloading. -> { bytes: Uint8Array, truncated }
export async function readCapped(res, maxBytes) {
  if (!res.body) return { bytes: new Uint8Array(0), truncated: false };
  const reader = res.body.getReader();
  const parts = [];
  let size = 0, truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const room = maxBytes - size;
    if (value.byteLength > room) { parts.push(value.subarray(0, room)); size += room; truncated = true; break; }
    parts.push(value); size += value.byteLength;
  }
  if (truncated) { try { reader.cancel().catch(() => {}); } catch { /* fine */ } }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { bytes.set(p, at); at += p.byteLength; }
  return { bytes, truncated };
}

// ---- making fetched text safe to hand back ----

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', middot: '·', bull: '•', hellip: '…', copy: '©', reg: '®', trade: '™', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,8});/gi, (m, e) => {
    if (e[0] !== '#') return Object.hasOwn(NAMED, e.toLowerCase()) ? NAMED[e.toLowerCase()] : m;
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
  });
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g;
// plain text only: tags dropped, then any < or > left over removed, control and direction characters removed, spaces collapsed, cut
export function clean(value, max) {
  const s = String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/[<>]/g, '').replace(CONTROL, ' ').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}
const text = (value, max) => clean(decodeEntities(value ?? ''), max);

function httpsLink(value, base) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try { const t = checkTarget(new URL(String(value ?? '').trim(), base).toString()); return t.url || ''; } catch { return ''; }
}

// ---- websites: <title> and the meta tags ----

// Removes comments and the contents of script, style, noscript and template, scanning forward only (no regex backtracking on big pages)
function stripBlocks(html) {
  const lower = html.toLowerCase();
  const OPEN = /<(script|style|noscript|template)\b/g;
  let out = '', at = 0;
  for (;;) {
    const c = lower.indexOf('<!--', at);
    OPEN.lastIndex = at;
    const m = OPEN.exec(lower);
    const b = m ? m.index : -1;
    if (c < 0 && b < 0) { out += html.slice(at); break; }
    if (c >= 0 && (b < 0 || c < b)) {
      out += html.slice(at, c);
      const end = lower.indexOf('-->', c + 4);
      if (end < 0) break;
      at = end + 3;
    } else {
      out += html.slice(at, b);
      const end = lower.indexOf(`</${m[1]}`, b + m[0].length);
      const close = end < 0 ? -1 : lower.indexOf('>', end);
      if (close < 0) break;
      at = close + 1;
    }
  }
  return out;
}

const GENERIC = /^(home|homepage|home page|welcome|index|untitled|start|landing|main|official site|official website)$/i;
const ATTR = /([a-z][a-z0-9:_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;

// html: the page as text; base: its final address (for relative image links). -> { name, description, image }
export function parseMeta(html, base) {
  let doc = stripBlocks(String(html));
  const headEnd = doc.search(/<\/head\s*>|<body\b/i);
  if (headEnd >= 0) doc = doc.slice(0, headEnd);
  const meta = {};
  for (const [tag] of doc.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = {};
    for (const m of tag.matchAll(ATTR)) attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
    const key = (attrs.property || attrs.name || '').toLowerCase().trim();
    if (key && typeof attrs.content === 'string' && !Object.hasOwn(meta, key)) meta[key] = attrs.content;
  }
  const titleMatch = /<title\b[^>]*>([^<]*)/i.exec(doc);
  const title = text(titleMatch ? titleMatch[1] : '', 200);
  const get = k => (Object.hasOwn(meta, k) ? meta[k] : '');
  const site = text(get('og:site_name'), 80);
  let name = site;
  if (!name) {
    // "Orbit Notes | Private notes with AI" -> "Orbit Notes"; "Home \ Orbit" -> "Orbit"; a bare "Home" -> the site's own name
    const parts = [text(get('og:title'), 200), title].flatMap(t => t.split(/\s+[|·•–—\\/-]\s+|:\s+/)).map(p => p.trim());
    name = parts.find(p => p && !GENERIC.test(p)) || '';
    if (!name) { try { const h = new URL(base).hostname.replace(/^www\./, ''); name = h.slice(0, h.indexOf('.')); } catch { /* no name */ } }
  }
  return {
    name: clean(name, 80),
    description: text(get('og:description') || get('description') || get('twitter:description'), 160),
    image: httpsLink(get('og:image:secure_url') || get('og:image') || get('og:image:url'), base),
  };
}

// ---- is it free? what a page says about price ----
//
// A guess from the words on the maker's own homepage and pricing page, shown to the maker as "looks free / looks paid"; the founder still
// checks it against the official docs. It never decides anything alone: a page that looks paid is pointed to launch@openorbia.com, and the
// maker can still fill in the form if the guess is wrong.

const PAID_SIGNS = [
  /[$€£]\s?\d{1,4}(?:[.,]\d{1,2})?\s*(?:\/|per|a)\s*(?:user|seat|member|editor|month|mo|year|yr)\b/,
  /\bstarting (?:at|from) [$€£]\s?\d/,
  /\b(?:contact|talk to) (?:our )?sales\b/,
  /\b(?:book|request|schedule) a demo\b/,
  /\b(?:\d{1,2}-day )?free trial\b/,
  /\bstart(?:ing)? (?:your |a )?trial\b/,
];
const FREE_SIGNS = [
  /\bfree (?:plan|tier|forever|version|edition|for individuals|for personal use|for developers)\b/,
  /\b(?:forever|always|totally|completely|100%) free\b/,
  /\bfree to (?:use|start)\b/,
  /\b(?:get started|start|use it) for free\b/,
  /\bopen[- ]source\b/,
  /\bno credit card\b/,
  /(?:^|[^\d.,])[$€£]\s?0(?:[.,]00)?(?![\d.,])/,
];

// visible words of a page: scripts, styles and comments dropped, tags dropped, lower case, one line
export function pageWords(html, max = 200000, keepCase = false) {
  const t = clean(decodeEntities(stripBlocks(String(html).slice(0, max))), max);
  return keepCase ? t : t.toLowerCase();
}

// words -> { verdict: 'free' | 'free_and_paid' | 'paid' | 'unclear', evidence: [short quotes] }
export function pricingSignal(words) {
  const w = String(words || '');
  const hit = res => res.map(re => { const m = re.exec(w); return m ? clean(m[0], 60) : ''; }).filter(Boolean);
  const free = hit(FREE_SIGNS), paid = hit(PAID_SIGNS);
  const verdict = free.length && !paid.length ? 'free' : free.length ? 'free_and_paid' : paid.length ? 'paid' : 'unclear';
  return { verdict, evidence: [...new Set([...free, ...paid])].slice(0, 3) };
}

// a link to the site's own pricing page, found among the page's links (same site only) -> a checked https address or ''
export function pricingLink(html, base) {
  let host;
  try { host = new URL(base).hostname.replace(/^www\./, ''); } catch { return ''; }
  const doc = stripBlocks(String(html));
  for (const m of doc.matchAll(/<a\b([^>]*)>([\s\S]{0,200}?)<\/a\s*>/gi)) {
    const attrs = {};
    for (const a of m[1].matchAll(ATTR)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
    const label = clean(decodeEntities(m[2]), 40).toLowerCase();
    const href = httpsLink(attrs.href, base);
    if (!href) continue;
    let u;
    try { u = new URL(href); } catch { continue; }
    if (u.hostname.replace(/^www\./, '') !== host) continue;
    if (/^(pricing|plans|plans & pricing|plans and pricing|prices)$/.test(label) || /^\/(pricing|plans|prices)\/?$/.test(u.pathname.toLowerCase())) { u.search = ''; return u.toString(); }
  }
  return '';
}

// the open-source licence a GitHub repository declares is its answer; source-available and unknown licences are left unclear
const NOT_FREE_LICENCE = /busl|business source|elastic|sspl|commons clause|proprietary|^other$|noassertion/i;
export function githubPricing(license) {
  if (license && !NOT_FREE_LICENCE.test(license)) return { verdict: 'free', evidence: [clean(license + ' licence', 60)], page: '' };
  return { verdict: 'unclear', evidence: [], page: '' };
}

// ---- GitHub: the public REST API, no token (GET /repos/{owner}/{repo}) ----

const RESERVED = new Set(['about', 'apps', 'collections', 'contact', 'customer-stories', 'enterprise', 'events', 'explore', 'features', 'login', 'marketplace', 'new', 'notifications', 'orgs', 'organizations', 'pricing', 'pulls', 'issues', 'search', 'settings', 'sponsors', 'topics', 'trending', 'join', 'site', 'security']);

// -> null (not github.com), { error } (github.com but not a repository) or { owner, repo }
export function githubRepo(link) {
  let u;
  try { u = new URL(link); } catch { return null; }
  if (!/^(www\.)?github\.com$/i.test(u.hostname)) return null;
  const [owner, rawRepo] = u.pathname.split('/').filter(Boolean);
  const repo = (rawRepo || '').replace(/\.git$/i, '');
  if (!owner || !repo || RESERVED.has(owner.toLowerCase()) || !/^[a-z0-9](?:[a-z0-9-]{0,38})$/i.test(owner) || !/^[a-z0-9._-]{1,100}$/i.test(repo) || /^\.+$/.test(repo)) {
    return { error: 'Paste the link to the repository itself, like https://github.com/you/your-tool' };
  }
  return { owner, repo };
}

const SPDX = /^[A-Za-z0-9.+-]{1,40}$/;
const isoDate = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '');

// a parsed /repos/{owner}/{repo} answer -> the lookup fields
export function fromGitHub(data, { owner, repo }) {
  const d = data && typeof data === 'object' ? data : {};
  const lic = d.license && typeof d.license === 'object' ? d.license : null;
  const license = lic ? (lic.spdx_id && lic.spdx_id !== 'NOASSERTION' && SPDX.test(lic.spdx_id) ? lic.spdx_id : clean(lic.name, 60)) : '';
  const topics = Array.isArray(d.topics) ? d.topics.filter(t => typeof t === 'string' && /^[a-z0-9][a-z0-9-]{0,49}$/.test(t)).slice(0, 10) : [];
  const stars = Number.isSafeInteger(d.stargazers_count) && d.stargazers_count >= 0 ? d.stargazers_count : null;
  const fullName = typeof d.full_name === 'string' && /^[a-z0-9-]+\/[a-z0-9._-]+$/i.test(d.full_name) ? d.full_name : `${owner}/${repo}`;
  return {
    source: 'github',
    url: `https://github.com/${fullName}`,
    name: clean(typeof d.name === 'string' ? d.name : repo, 80),
    description: clean(d.description, 160),
    license,
    website: d.homepage ? httpsLink(d.homepage) : '',
    image: d.owner && typeof d.owner === 'object' ? httpsLink(d.owner.avatar_url) : '',
    stars,
    updated: isoDate(d.pushed_at),
    topics,
    archived: d.archived === true,
  };
}

// ---- images: only a small raster image, as a data: URL ----

const IMAGE_TYPES = [
  ['image/png', b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
  ['image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/gif', b => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38],
  ['image/webp', b => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50],
];
export function sniffImage(bytes) {
  const hit = bytes.length >= 12 && IMAGE_TYPES.find(([, test]) => test(bytes));
  return hit ? hit[0] : '';
}
function base64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function imageData(link, { fetchImpl, signal }) {
  if (!link) return '';
  try {
    const { res } = await safeFetch(link, { fetchImpl, signal, accept: 'image/png,image/jpeg,image/gif,image/webp' });
    if (!res.ok) { discard(res); return ''; }
    const { bytes, truncated } = await readCapped(res, MAX_IMAGE_BYTES);
    const type = truncated ? '' : sniffImage(bytes);
    return type ? `data:${type};base64,${base64(bytes)}` : '';
  } catch (e) {
    if (signal.aborted) throw e;
    return '';
  }
}

// ---- the lookup ----

// The homepage's words, and the pricing page's when the homepage links to one (best effort, 2.5 seconds, same site only).
async function readPricing(html, url, { fetchImpl, signal }) {
  const page = pricingLink(html, url);
  let words = pageWords(html), seen = '';
  if (page && page !== url) {
    const ctl = new AbortController();
    const stop = () => ctl.abort();
    signal.addEventListener('abort', stop);
    const timer = setTimeout(stop, 2500);
    try {
      const { res } = await safeFetch(page, { fetchImpl, signal: ctl.signal, accept: 'text/html,application/xhtml+xml' });
      if (res.ok && /^(text\/html|application\/xhtml\+xml)\b/.test((res.headers.get('content-type') || '').toLowerCase())) {
        const { bytes } = await readCapped(res, MAX_PAGE_BYTES);
        words = pageWords(new TextDecoder().decode(bytes)) + ' ' + words;
        seen = page;
      } else discard(res);
    } catch (e) {
      if (signal.aborted) throw e;   // the whole lookup ran out of time; a pricing page that failed alone just adds nothing
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
    }
  }
  return { ...pricingSignal(words), page: seen };
}

// link: a checked https URL. -> the fields, or throws LookupError
export async function lookup(link, { fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  const signal = ctl.signal;
  try {
    const gh = githubRepo(link);
    let out;
    if (gh && gh.error) throw new LookupError('not_a_repo', gh.error, 400);
    if (gh) {
      const { res } = await safeFetch(`https://api.github.com/repos/${gh.owner}/${gh.repo}`, { fetchImpl, signal, accept: 'application/vnd.github+json' });
      if (res.status === 404) { discard(res); throw new LookupError('not_found', 'GitHub has no public repository at that link. Check it, or fill in the form yourself.', 404); }
      if (res.status === 403 || res.status === 429) { discard(res); throw new LookupError('github_busy', 'GitHub is not answering us right now. Please fill in the form yourself, or try again later.', 503); }
      if (!res.ok) { discard(res); throw new LookupError('unreachable', 'GitHub did not answer. Please fill in the form yourself.', 502); }
      const { bytes, truncated } = await readCapped(res, MAX_PAGE_BYTES);
      if (truncated) throw new LookupError('too_large', 'GitHub\'s answer was too large to read.');
      let data;
      try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new LookupError('unreadable', 'GitHub\'s answer could not be read. Please fill in the form yourself.'); }
      out = fromGitHub(data, gh);
      out.pricing = githubPricing(out.license);
    } else {
      const { res, url } = await safeFetch(link, { fetchImpl, signal, accept: 'text/html,application/xhtml+xml' });
      if (!res.ok) { discard(res); throw new LookupError('unreachable', `That page answered with an error (${res.status}). Check the link, or fill in the form yourself.`, 502); }
      const type = (res.headers.get('content-type') || '').toLowerCase();
      if (!/^(text\/html|application\/xhtml\+xml)\b/.test(type)) { discard(res); throw new LookupError('not_html', 'That link is not a web page. Paste your website or GitHub repository.'); }
      const { bytes } = await readCapped(res, MAX_PAGE_BYTES);   // a longer page is cut: the title and meta tags are at the top
      const html = new TextDecoder().decode(bytes);
      const meta = parseMeta(html, url);
      out = { source: 'website', url, name: meta.name, description: meta.description, license: '', website: url, image: meta.image, stars: null, updated: '', topics: [], archived: false };
      out.pricing = await readPricing(html, url, { fetchImpl, signal });
    }
    out.image_data = await imageData(out.image, { fetchImpl, signal });
    return out;
  } catch (e) {
    if (signal.aborted) throw new LookupError('timeout', `That site took more than ${Math.max(1, Math.round(timeoutMs / 1000))} seconds to answer. Please fill in the form yourself.`, 504);
    if (e instanceof LookupError) throw e;
    throw new LookupError('unreachable', 'We could not reach that site. Check the link, or fill in the form yourself.', 502);
  } finally {
    clearTimeout(timer);
  }
}

// ---- the endpoint ----

const reply = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });
const fail = (status, code, error, extra) => reply(status, { ok: false, code, error }, extra);

export async function handleLookup({ request, env, now = Date.now(), fetchImpl = fetch, timeoutMs = TIMEOUT_MS }) {
  let already = null;
  if (!requestIsOurs(request)) return fail(403, 'forbidden_origin', 'This can only be used from openorbia.com.');
  if (!env || !env.DB || typeof env.VOTE_SECRET !== 'string' || !env.VOTE_SECRET) return fail(503, 'not_configured', 'Filling in from a link is not available right now. Please fill in the form yourself.');
  try {
    const limited = await rateLimit(env.DB, env.VOTE_SECRET, { scope: 'lookup', ...LOOKUP_LIMIT }, visitor(request), now);
    if (limited) return fail(429, 'rate_limited', 'You have looked up many links in the last hour. Please fill in the form yourself.', { 'retry-after': String(limited.wait) });
    const type = (request.headers.get('content-type') || '').toLowerCase();
    if (!type.startsWith('application/json')) return fail(415, 'unsupported_media_type', 'Send the link as JSON.');
    const raw = await request.text();
    if (raw.length > MAX_BODY_CHARS) return fail(400, 'bad_request', 'That request is too large.');
    let body;
    try { body = JSON.parse(raw); } catch { return fail(400, 'bad_request', 'That request could not be read.'); }
    const t = checkTarget(body && typeof body === 'object' && typeof body.url === 'string' ? body.url : '');
    if (t.error) return fail(400, 'invalid_url', t.error);
    // already listed, or already submitted? (lib/duplicates.js) Said even when the page itself can't be read
    already = await findDuplicate(env.DB, t.url);
    const found = await lookup(t.url, { fetchImpl, timeoutMs });
    return reply(200, { ok: true, ...found, already });
  } catch (e) {
    if (e instanceof LookupError) return reply(e.status, { ok: false, code: e.code, error: e.message, ...(already ? { already } : {}) });
    return fail(500, 'server_error', 'Something went wrong on our side. Please fill in the form yourself.');
  }
}
