// OpenOrbia Verified Free: a standard a Launch List tool meets or doesn't, worked out from its Free facts every time a page loads.
// Nobody sets it by hand, and no maker can buy it. A tool loses it on its own the day its last check is more than 3 months old, and
// at once when a re-check changes a fact it depends on.
//   /verified-free/   the rules and every tool that meets them
//   tool pages        one line under the Free facts, only for tools that meet them

import { esc } from './html.js';
import { layout } from './layout.js';
import { NOT_AN_AUDIT } from './how-we-check.js';
import { TOOLS, CATEGORIES } from '../public/assets/tools.js';
import { formatChecked, needsPaidService } from '../public/assets/facts.js';

export const VERIFIED_PATH = '/verified-free/';
export const VERIFIED_NAME = 'OpenOrbia Verified Free';
export const MAX_AGE_DAYS = 92; // "at least every 3 months" (RECHECK_POLICY in lib/how-we-check.js)

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const ageDays = (date, now) => (now - Date.parse(`${date}T12:00:00Z`)) / 864e5;

// Each rule: what it promises, and how the data shows it
export const RULES = [
  { id: 'free', text: 'A real free way to use it: an open-source license or a free plan, not a trial.', test: () => true, note: 'Every listed tool meets this; it is our listing rule.' },
  { id: 'card', text: 'No payment card needed for the free part, as the official docs state.', test: f => f.cardRequired === 'no' },
  { id: 'paid', text: 'Useful without paying for another service (a paid AI plan may be one choice, never the only one).', test: f => (f.paidDeps?.level || 'none') !== 'required' },
  { id: 'catch', text: 'The catch is written down: the limit or cost a new user should know about.', test: f => typeof f.catch === 'string' && f.catch.trim() !== '' },
  { id: 'sources', text: 'Every fact comes from the tool\'s official pages, linked on its OpenOrbia page.', test: f => (f.sources || []).some(u => String(u).startsWith('https://')) },
  { id: 'fresh', text: 'Checked against those docs in the last 3 months.', test: (f, now) => ISO.test(f.lastChecked || '') && ageDays(f.lastChecked, now) <= MAX_AGE_DAYS },
  { id: 'independent', text: 'Not built by OpenOrbia\'s founder, and not a tool the founder has ruled out of featuring: we don\'t certify our own.', test: (f, now, t) => !t.founder && f.featureOnHomepage !== false },
];

// -> { ok, failed: [rule ids], expires: 'YYYY-MM-DD' | null }
export function verifiedFree(tool, now = Date.now()) {
  const f = tool.facts || {};
  const failed = RULES.filter(r => !r.test(f, now, tool)).map(r => r.id);
  const expires = ISO.test(f.lastChecked || '') ? new Date(Date.parse(`${f.lastChecked}T12:00:00Z`) + MAX_AGE_DAYS * 864e5).toISOString().slice(0, 10) : null;
  return { ok: failed.length === 0, failed, expires };
}

export const verifiedTools = (now = Date.now()) => TOOLS.filter(t => verifiedFree(t, now).ok);

// Why a tool misses, in plain words, one reason per failed rule (added 2026-12-01 after an outside audit asked why only 46 of 51
// tools qualify). Text only; callers escape it.
export function missReasons(tool, now = Date.now()) {
  const f = tool.facts || {};
  const failed = verifiedFree(tool, now).failed;
  return failed.map(id => {
    if (id === 'card') return f.cardRequired === 'yes' ? (failed.includes('paid') ? 'It needs a payment card for the paid service it requires.' : 'It needs a payment card.') :'Its official docs don’t say whether a payment card is needed.';
    if (id === 'paid') return `It needs a paid service to be useful${f.paidDeps?.what ? `: ${f.paidDeps.what}` : ''}.`;
    if (id === 'catch') return 'Its catch isn’t written down yet.';
    if (id === 'sources') return 'No official source is linked for its facts yet.';
    if (id === 'fresh') return ISO.test(f.lastChecked || '') ? `Its last check (${formatChecked(f.lastChecked)}) is more than 3 months old.` : 'It has no recorded check date.';
    return tool.founder ? 'It is built by OpenOrbia’s founder, and we don’t certify our own tools.' : 'OpenOrbia’s founder has ruled out featuring it, so we don’t certify it.';
  });
}

// How the counts fit together, so the Launch List, the Free AI Index and this page never seem to disagree:
// every listed tool -> those that run free (no paid service required, the Launch List's default view) -> those that meet the standard
export function verifiedCounts(now = Date.now()) {
  const runsFree = TOOLS.filter(t => !needsPaidService(t.facts)).length;
  return { listed: TOOLS.length, runsFree, verified: verifiedTools(now).length };
}

// The line on a tool page that misses: which fact keeps it out, so a visitor never has to guess (the /verified-free/ page promises it)
export function verifiedMissLine(tool, now = Date.now()) {
  const reasons = missReasons(tool, now);
  if (!reasons.length) return '';
  return `<p class="tool-note verified-miss">Not <a href="${VERIFIED_PATH}">${VERIFIED_NAME}</a> today. ${esc(reasons.join(' '))}</p>`;
}

// The line on a tool page: only when the tool meets the standard
export function verifiedLine(tool, now = Date.now()) {
  const v = verifiedFree(tool, now);
  if (!v.ok) return '';
  return `<p class="verified-line"><a href="${VERIFIED_PATH}"><span aria-hidden="true">✓</span> ${VERIFIED_NAME}</a>: no card, no paid service required, the catch disclosed, checked ${esc(formatChecked(tool.facts.lastChecked))}. It lapses after ${esc(formatChecked(v.expires))} unless re-checked.</p>`;
}

export function renderVerified(now = Date.now()) {
  const list = verifiedTools(now);
  const c = verifiedCounts(now);
  const missing = TOOLS.filter(t => !verifiedFree(t, now).ok);
  const groups = Object.entries(CATEGORIES).map(([key, name]) => [name, list.filter(t => t.category === key)]).filter(([, ts]) => ts.length);
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${list.length} of ${TOOLS.length} tools today</span>
  <h1>OpenOrbia <em>Verified Free</em></h1>
  <p>A short standard for free AI tools. A tool meets it or it doesn't, worked out from its checked facts every time this page loads. Nobody can pay for it, and nobody sets it by hand.</p>
</section>
<section class="about" aria-labelledby="vf-rules-h">
  <h2 id="vf-rules-h">The standard</h2>
  <ol>${RULES.map(r => `<li>${esc(r.text)}${r.note ? ` <span class="tool-note">${esc(r.note)}</span>` : ''}</li>`).join('')}</ol>
  <h3>How a tool loses it</h3>
  <ul>
    <li>On its own, the day its last check is more than 3 months old. It comes back when the tool is re-checked.</li>
    <li>At once, when a re-check finds the card, paid-service or catch facts no longer meet the standard.</li>
    <li>When the tool leaves the list.</li>
  </ul>
  <p class="tool-note">What it is not: a review of quality, and not a security check. ${esc(NOT_AN_AUDIT)}</p>
</section>
<section class="about" aria-labelledby="vf-list-h">
  <h2 id="vf-list-h">Tools that meet it today</h2>
  ${groups.map(([name, ts]) => `<h3>${esc(name)}</h3><ul>${ts.map(t => `<li><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a> <span class="tool-note">checked ${esc(formatChecked(t.facts.lastChecked))}</span></li>`).join('')}</ul>`).join('')}
</section>
<section class="about" aria-labelledby="vf-miss-h">
  <h2 id="vf-miss-h">How the numbers fit</h2>
  <p>OpenOrbia lists ${c.listed} tools. ${c.runsFree} of them run free with no paid service required (the Runs free filter on <a href="/tools/?free=1">All tools</a>). ${c.verified} meet every rule above. The tools below are still listed; each misses at least one rule, for the reason shown, which is also on its own page. These are three different counts, each a subset of the one before: listed, then run free, then meet every rule. A tool can run free and still miss the standard, for example when its docs don’t say whether a card is needed.</p>
  ${missing.length ? `<ul>${missing.map(t => `<li><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a>: ${esc(missReasons(t, now).join(' '))}</li>`).join('')}</ul>` : '<p>Every listed tool meets it today.</p>'}
  <p class="tool-note">Makers can <a href="/contact/">send the official page</a> that settles a missing fact, and we re-check the tool.</p>
</section>
<section class="about" aria-labelledby="vf-who-h">
  <h2 id="vf-who-h">Who runs this label</h2>
  <p>OpenOrbia and this standard are run by one person, its founder, who is not independent of the site. The founder also sells an optional <a href="/directories/">directory-submission service</a> to makers. That service never changes a listing, a launch, a rank, a vote or whether a tool meets this standard: the standard is computed from the checked facts above, nobody sets it by hand, and no payment is involved in it. Tools built by the founder, or ruled out of featuring by the founder, are never certified. If you think a fact is wrong, <a href="/contact/">tell us</a> and we will re-check it against the official page.</p>
</section>`;
  return layout({
    title: 'Verified Free: a standard for free AI tools | OpenOrbia',
    description: `${list.length} free AI tools meet the OpenOrbia Verified Free standard today: no card, no paid service required, the catch disclosed, checked in the last 3 months.`,
    path: VERIFIED_PATH,
    body,
  });
}

export const verifiedResponse = ({ now = Date.now() } = {}) => new Response(renderVerified(now), {
  status: 200,
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' },
});
