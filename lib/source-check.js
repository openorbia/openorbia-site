// Weekly source check: re-reads the official pages behind every Launch List tool (the `sources` in
// data/free-facts.json) and reports what changed since the last run, so a free tier, price or card
// requirement that changed upstream is caught before a visitor finds it. Pure functions only; the
// network and file work is in scripts/check-sources.mjs.

import { createHash } from 'node:crypto';

// One entry per distinct source URL, with the tools that cite it.
export function sourceTargets(facts) {
  const byUrl = new Map();
  for (const t of facts) {
    for (const url of t.sources || []) {
      if (!byUrl.has(url)) byUrl.set(url, { url, fetchUrl: toFetchUrl(url), tools: [] });
      byUrl.get(url).tools.push(t.name);
    }
  }
  return [...byUrl.values()];
}

// GitHub pages are fetched as the raw file: the HTML page around a README changes with every star and
// commit, the README itself only when the maker edits it.
export function toFetchUrl(url) {
  const u = new URL(url);
  if (u.hostname === 'github.com') {
    const [owner, repo, kind, ref, ...path] = u.pathname.split('/').filter(Boolean);
    if (owner && repo && !kind) return `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/README.md`;
    if (owner && repo && kind === 'blob' && ref && path.length) return `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path.join('/')}`;
  }
  u.hash = '';
  return u.toString();
}

// A repository's README may be named README.md, Readme.md, README.MD and so on (2026-12-27: agentic_security uses Readme.md and
// presidio README.MD, and both were reported as broken links). The raw file host is case-sensitive, so on a 404 for README.md the
// check tries these names in turn before it calls the link broken.
export const README_NAMES = ['README.md', 'Readme.md', 'readme.md', 'README.MD', 'README.rst', 'README.markdown', 'README'];
export function readmeAlternatives(fetchUrl) {
  const m = /^(https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/HEAD\/)README\.md$/.exec(fetchUrl);
  return m ? README_NAMES.slice(1).map(n => m[1] + n) : [];
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', euro: '€', pound: '£' };

// The readable text of a page, one line per block, so a diff shows whole sentences.
export function pageText(body, contentType = '') {
  let s = String(body);
  if (/html/i.test(contentType) || /^\s*<(!doctype|html)/i.test(s)) {
    s = s
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/?(p|div|li|ul|ol|tr|td|th|table|section|article|header|footer|nav|main|aside|h[1-6]|br|hr|dd|dt|dl|blockquote|pre)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
        if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
        return ENTITIES[e.toLowerCase()] ?? m;
      });
  }
  return s.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

// Words that decide whether a tool is still free for our readers.
const PRICING = /\b(free|freemium|pricing|prices?|paid|trial|credit card|card required|subscriptions?|per month|monthly|per year|annual|per seat|per user|plans?|tiers?|licen[cs]e[sd]?|enterprise|billing|billed|pay as you go|usage limits?|quota|open[- ]source|self[- ]host(ed|ing)?)\b|[$€£]\s?\d/i;

export function pricingLines(text) {
  const out = new Set();
  for (const line of text.split('\n')) {
    if (!PRICING.test(line)) continue;
    out.add(line.length > 300 ? `${line.slice(0, 297)}...` : line);
  }
  return [...out];
}

export const hashText = text => createHash('sha256').update(text).digest('hex').slice(0, 16);

// What a fetch turned into, stored per URL in the snapshots file (.ops-cache/source-snapshots.json; the Actions cache in CI).
export function snapshotOf(text) {
  return { hash: hashText(text), pricing: pricingLines(text) };
}

// prev = last stored snapshot (or undefined), now = { ok, httpStatus, error?, snapshot? }.
export function compare(prev, now) {
  if (!now.ok) return { status: now.httpStatus === 404 || now.httpStatus === 410 ? 'broken' : 'error', detail: now.error || `HTTP ${now.httpStatus}` };
  if (!prev) return { status: 'new' };
  if (prev.hash === now.snapshot.hash) return { status: 'unchanged' };
  const before = new Set(prev.pricing || []), after = new Set(now.snapshot.pricing);
  const added = [...after].filter(l => !before.has(l)), removed = [...before].filter(l => !after.has(l));
  return added.length || removed.length ? { status: 'pricing', added, removed } : { status: 'changed' };
}

// ---- robots.txt (RFC 9309) ----

export const AGENT_TOKEN = 'OpenOrbiaSourceCheck';
export const USER_AGENT = `${AGENT_TOKEN}/1.0 (+https://www.openorbia.com/how-we-check/)`;

// The rules that apply to us: the groups naming our product token, or else the "*" groups. [] = everything allowed.
export function robotsRules(text, token = AGENT_TOKEN) {
  const groups = [];
  let cur = null, lastWasAgent = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2].trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) groups.push(cur = { agents: [], rules: [] });
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (key === 'allow' || key === 'disallow') && value) cur.rules.push({ allow: key === 'allow', path: value });
    }
  }
  const mine = groups.filter(g => g.agents.includes(token.toLowerCase()));
  return (mine.length ? mine : groups.filter(g => g.agents.includes('*'))).flatMap(g => g.rules);
}

// "*" matches anything, a "$" at the end anchors the end; every other character is literal
const ruleRegex = path => new RegExp('^' + path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));

// The longest matching rule wins; on a tie, Allow wins. /robots.txt itself is always allowed.
export function robotsAllows(rules, pathAndQuery) {
  if (pathAndQuery === '/robots.txt') return true;
  let best = null;
  for (const r of rules) {
    if (!ruleRegex(r.path).test(pathAndQuery)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

// What a robots.txt fetch means: 2xx = its rules; 4xx = no rules (allowed); 5xx or unreachable = assume everything is disallowed.
export function robotsPolicy({ ok, httpStatus, text }) {
  if (ok) return { rules: robotsRules(text) };
  if (httpStatus >= 400 && httpStatus < 500) return { rules: [] };
  return { blocked: `robots.txt could not be read${httpStatus ? ` (HTTP ${httpStatus})` : ''}, so the site is skipped` };
}

// ---- pacing ----

export const MIN_DAYS_BETWEEN_RUNS = 6;

// True when the last saved run is under 6 days old, so no page is fetched twice in a week.
export function tooSoon(checkedAt, now = Date.now(), days = MIN_DAYS_BETWEEN_RUNS) {
  const last = Date.parse(checkedAt || '');
  return Number.isFinite(last) && now - last < days * 864e5;
}

// Targets grouped by the host they are fetched from: each host gets one request at a time.
export function byHost(targets) {
  const groups = new Map();
  for (const t of targets) {
    const host = new URL(t.fetchUrl).host;
    if (!groups.has(host)) groups.set(host, []);
    groups.get(host).push(t);
  }
  return [...groups.entries()].map(([host, list]) => ({ host, targets: list }));
}

// ---- the report ----

// Page text as a Markdown code span, so nothing in it is a link, a format or an @mention.
export function codeSpan(text) {
  const s = String(text).replace(/[\r\n]+/g, ' ');
  const longest = Math.max(0, ...(s.match(/`+/g) || []).map(r => r.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence} ${s} ${fence}`;
}

const quote = l => `    - ${codeSpan(l)}`;

// What a pricing change might mean for a listing: plain word checks, shown as hints for a person to confirm against the page, never
// applied. `listing` = { freeTier, cardRequired, catch }; added/removed = the pricing lines that appeared and disappeared.
export function changeHints(listing, added = [], removed = []) {
  const now = added.join(' ').toLowerCase(), gone = removed.join(' ').toLowerCase(), hints = [];
  if (!listing) return hints;
  if (listing.cardRequired === 'no' && /(credit )?card (is )?required|requires? a (credit )?card|enter (your )?(credit )?card/.test(now)) hints.push('The page now mentions a card being required, and the listing says "Card required: No".');
  if (listing.cardRequired !== 'no' && /no (credit )?card( required| needed)?/.test(now)) hints.push('The page now says no card is needed, and the listing does not say "No".');
  if (/\bfree\b/.test(gone) && !/\bfree\b/.test(now)) hints.push('A line with "free" disappeared and no new line says "free": check the free tier still exists.');
  if (/\b(trial|free for \d+ days)\b/.test(now) && !/trial/i.test(listing.freeTier || '')) hints.push('The page now mentions a trial: check the free tier is not trial-only now.');
  const nums = t => [...t.matchAll(/\b\d[\d,.]*\s*(k|m)?\b/g)].map(m => m[0].replace(/\s/g, ''));
  const listed = nums(String(listing.freeTier || '').toLowerCase());
  if (listed.length && listed.some(n => !now.includes(n)) && listed.some(n => gone.includes(n))) hints.push(`A number in the listing's free tier (${listed.join(', ')}) was on a line that changed: check the limit.`);
  return hints;
}

// Markdown for the weekly issue. `results` = [{ url, tools, status, detail?, added?, removed? }]. `listings` (optional) = tool name ->
// { freeTier, cardRequired, catch, editUrl }: shown next to each pricing change, with hints, so the fix is a quick decision.
export function buildReport(results, date, listings = {}) {
  const by = s => results.filter(r => r.status === s);
  const pricing = by('pricing'), broken = by('broken'), errors = by('error'), changed = by('changed'), fresh = by('new'), robots = by('robots');
  const name = r => `**${r.tools.join(', ')}**: ${r.url}`;
  const checked = results.length - robots.length;
  const lines = [`# Source check, ${date}`, '',
    `${checked} official pages checked. ${pricing.length} with pricing words changed, ${broken.length} broken, ${errors.length} unreachable, ${changed.length} changed elsewhere, ${by('unchanged').length} unchanged. ${robots.length} skipped (robots.txt).`];
  if (fresh.length && fresh.length === checked) lines.push('', 'First run: every page was saved as the starting point, so there is nothing to compare yet.');
  if (pricing.length) {
    lines.push('', '## Check these listings', '', 'Lines that mention pricing, free tiers, cards or licenses changed. Update the facts and `lastChecked` if the listing is now wrong.');
    for (const r of pricing) {
      lines.push('', `- ${name(r)}`);
      if (r.added.length) lines.push('  - Now says:', ...r.added.map(quote));
      if (r.removed.length) lines.push('  - No longer says:', ...r.removed.map(quote));
      for (const t of r.tools) {
        const l = listings[t];
        if (!l) continue;
        lines.push(`  - **${t}** listing now: free tier ${codeSpan(l.freeTier || '?')}, card ${codeSpan(l.cardRequired || '?')}, catch ${codeSpan(l.catch || '?')}${l.editUrl ? ` ([edit](${l.editUrl}))` : ''}`);
        for (const h of changeHints(l, r.added, r.removed)) lines.push(`    - Hint: ${h}`);
      }
    }
  }
  if (broken.length) lines.push('', '## Broken source links', '', ...broken.map(r => `- ${name(r)} (${codeSpan(r.detail)})`));
  if (errors.length) lines.push('', '## Could not be read this week', '', 'Often temporary (rate limits, bot checks). Check by hand if a page shows up here two weeks in a row.', '', ...errors.map(r => `- ${name(r)} (${codeSpan(r.detail)})`));
  if (robots.length) lines.push('', '## Skipped: robots.txt does not allow it', '', 'Not fetched. Check these by hand.', '', ...robots.map(r => `- ${name(r)} (${codeSpan(r.detail)})`));
  if (changed.length) lines.push('', '## Changed, but no pricing words moved', '', ...changed.map(r => `- ${name(r)}`));
  if (fresh.length && fresh.length < checked) lines.push('', '## New sources (saved as a starting point)', '', ...fresh.map(r => `- ${name(r)}`));
  return lines.join('\n') + '\n';
}

// GitHub refuses an issue body of 65,536 characters or more: cut at a line, below the limit, and say where the rest is.
export const ISSUE_BODY_MAX = 60000;
export function capReport(md, max = ISSUE_BODY_MAX) {
  if (md.length <= max) return md;
  const note = '\n\n_The report was cut here to fit in an issue. The full report is in the run summary._\n';
  const cut = md.slice(0, max - note.length);
  return cut.slice(0, Math.max(0, cut.lastIndexOf('\n'))) + note;
}

// ---- renewing "Docs checked" when the docs did not change (2026-12-25) ----

// The day a page's current text was first seen: kept while the text stays the same, reset when it changes. A snapshot saved before
// this existed has no `since`: it gets the previous run's day, the earliest day we know that text was there.
export function sinceFor(prev, snapshot, today, prevRunDay) {
  if (prev && prev.hash === snapshot.hash) return prev.since || prevRunDay || today;
  return today;
}

export const RENEW_AFTER_DAYS = 60;

// A tool's "Docs checked" date can move to today only when a person checked its facts against exactly the text every one of its
// sources shows now: each source was read in the latest run (`seen` is that run's day) and has shown this same text since on or
// before the tool's lastChecked day. Then the docs still say what was checked. Anything else (a change, a page we could not read or
// were not allowed to read, no source at all) stays for a person. Only tools checked RENEW_AFTER_DAYS or more ago, so the dates
// don't move every week. Uses only the snapshot store's dates and hashes, never page text.
// facts = data/free-facts.json; store = the snapshot store { checkedAt, pages: url -> { hash, since, seen } }.
export function renewable(facts, store, today, after = RENEW_AFTER_DAYS) {
  const runDay = store && store.checkedAt ? String(store.checkedAt).slice(0, 10) : null, pages = (store && store.pages) || {};
  if (!runDay) return [];
  const age = d => (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 864e5;
  if (age(runDay) > 7) return [];   // the latest run is more than a week old: nothing is known about this week
  return facts.filter(t => {
    const src = t.sources || [];
    if (!src.length || !t.lastChecked || age(t.lastChecked) < after) return false;
    return src.every(u => pages[u] && pages[u].seen === runDay && pages[u].since && pages[u].since <= t.lastChecked);
  }).map(t => ({ repo: t.repo, name: t.name, from: t.lastChecked }));
}

// True when a person should look this week.
export const needsLook = results => results.some(r => r.status === 'pricing' || r.status === 'broken');
