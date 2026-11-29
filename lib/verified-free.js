// OpenOrbia Verified Free: a standard a Launch List tool meets or doesn't, worked out from its Free facts every time a page loads.
// Nobody sets it by hand, and no maker can buy it. A tool loses it on its own the day its last check is more than 3 months old, and
// at once when a re-check changes a fact it depends on.
//   /verified-free/   the rules and every tool that meets them
//   tool pages        one line under the Free facts, only for tools that meet them

import { esc } from './html.js';
import { layout } from './layout.js';
import { NOT_AN_AUDIT } from './how-we-check.js';
import { TOOLS, CATEGORIES } from '../public/assets/tools.js';
import { formatChecked } from '../public/assets/facts.js';

export const VERIFIED_PATH = '/verified-free/';
export const VERIFIED_NAME = 'OpenOrbia Verified Free';
export const MAX_AGE_DAYS = 92; // "at least every 3 months" (RECHECK_POLICY in lib/how-we-check.js)

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const ageDays = (date, now) => (now - Date.parse(`${date}T12:00:00Z`)) / 864e5;

// Each rule: what it promises, and how the data shows it
export const RULES = [
  { id: 'free', text: 'A real free way to use it: an open-source license or a free plan, not a trial.', test: () => true, note: 'Every Launch List tool meets this; it is our listing rule.' },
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

// The line on a tool page: only when the tool meets the standard
export function verifiedLine(tool, now = Date.now()) {
  const v = verifiedFree(tool, now);
  if (!v.ok) return '';
  return `<p class="verified-line"><a href="${VERIFIED_PATH}"><span aria-hidden="true">✓</span> ${VERIFIED_NAME}</a>: no card, no paid service required, the catch disclosed, checked ${esc(formatChecked(tool.facts.lastChecked))}. It lapses after ${esc(formatChecked(v.expires))} unless re-checked.</p>`;
}

export function renderVerified(now = Date.now()) {
  const list = verifiedTools(now);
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
    <li>When the tool leaves the Launch List.</li>
  </ul>
  <p class="tool-note">What it is not: a review of quality, and not a security check. ${esc(NOT_AN_AUDIT)}</p>
</section>
<section class="about" aria-labelledby="vf-list-h">
  <h2 id="vf-list-h">Tools that meet it today</h2>
  ${groups.map(([name, ts]) => `<h3>${esc(name)}</h3><ul>${ts.map(t => `<li><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a> <span class="tool-note">checked ${esc(formatChecked(t.facts.lastChecked))}</span></li>`).join('')}</ul>`).join('')}
  <p class="tool-note">A tool not listed here may still be free: often the docs don't say whether a card is needed, or a paid service is required. Its page shows which fact is missing. Makers can <a href="/contact/">send the official page</a> that settles it.</p>
</section>`;
  return layout({
    title: 'OpenOrbia Verified Free: the standard for free AI tools | OpenOrbia',
    description: `${list.length} free AI tools meet the OpenOrbia Verified Free standard today: no card, no paid service required, the catch disclosed, checked against the docs in the last 3 months.`,
    path: VERIFIED_PATH,
    body,
  });
}

export const verifiedResponse = ({ now = Date.now() } = {}) => new Response(renderVerified(now), {
  status: 200,
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' },
});
