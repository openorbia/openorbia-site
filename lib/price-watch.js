// /price-watch/: AI Tool Price Watch (founder's request, 2026-12-26). The changes that matter to someone choosing a free AI tool,
// in plain words, newest first: a tool now needs a card or no longer does, now needs a paid service or no longer does, its free plan
// or license changed, or it left the list. Built from the Free AI Index history (data/free-ai-index.json), so nothing is typed in.
//
// Honest by design: a change means OpenOrbia's listing changed after a check against the tool's docs. The page shows the old and new
// wording and never guesses whether a free plan got "better" or "worse" when only its wording changed. Wording-only edits to the
// catch, setup and data facts are listed apart, folded, so the main list stays about money. The feed is /feeds/changes.xml.

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { dayLabelLong } from './time.js';
import { TRACKED } from './free-ai-index-data.js';
import { TOOLS } from '../public/assets/tools.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };
import { monthLinks } from './monthly-report.js';

export const PRICE_WATCH_PATH = '/price-watch/';
const LIVE = new Set(TOOLS.map(t => t.slug));
const noon = date => Date.parse(`${date}T12:00:00Z`);
const shown = v => (v === null || v === undefined ? 'not stated' : v === 'not confirmed' ? 'not confirmed in the docs' : String(v));

// One field change -> { headline, kind: 'money' | 'other' }
export function describe(field, from, to) {
  if (field === 'cardRequired') {
    if (to === 'yes') return { headline: 'Now needs a card', kind: 'money' };
    if (to === 'no') return { headline: 'No longer needs a card', kind: 'money' };
    return { headline: 'Card requirement no longer confirmed in the docs', kind: 'money' };
  }
  if (field === 'paidDeps') {
    if (to === 'required') return { headline: 'Now needs a paid service to work', kind: 'money' };
    if (from === 'required') return { headline: 'No longer needs a paid service', kind: 'money' };
    return { headline: 'Paid-service need changed', kind: 'money' };
  }
  if (field === 'freeTier') return { headline: 'Free plan changed', kind: 'money' };
  if (field === 'license') return { headline: 'License changed', kind: 'money' };
  return { headline: `${TRACKED[field] || field} updated`, kind: 'other' };
}

// Every event, newest first: [{ date, slug, name, headline, kind, from, to, field }]
export function priceEvents(history = HISTORY) {
  const out = [];
  (history.entries || []).forEach((e, i) => {
    if (i === 0) return;   // the first version lists every tool as added; not news
    for (const r of e.removed || []) out.push({ date: e.date, slug: r.slug, name: r.name, headline: "Removed from OpenOrbia's list", kind: 'money', field: null });
    for (const c of e.changed || []) for (const f of c.fields) out.push({ date: e.date, slug: c.slug, name: c.name, field: f.field, from: f.from, to: f.to, ...describe(f.field, f.from, f.to) });
  });
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
}

export function recentlyAdded(history = HISTORY, n = 12) {
  const entries = (history.entries || []).slice(1);
  return entries.flatMap(e => (e.added || []).map(a => ({ ...a, date: e.date }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, n);
}

const link = ev => (LIVE.has(ev.slug) ? `<a href="/tool/${esc(ev.slug)}/">${esc(ev.name)}</a>` : esc(ev.name));
const item = ev => `<li><time datetime="${esc(ev.date)}">${esc(dayLabelLong(noon(ev.date)))}</time> · <b>${link(ev)}</b>: ${esc(ev.headline)}${ev.field ? `<br><span class="tool-note">From “${esc(shown(ev.from))}” to “${esc(shown(ev.to))}”</span>` : ''}</li>`;

export function renderPriceWatch(history = HISTORY) {
  const events = priceEvents(history);
  const money = events.filter(e => e.kind === 'money'), other = events.filter(e => e.kind === 'other');
  const added = recentlyAdded(history);
  const count = h => money.filter(e => e.headline === h).length;
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${number(money.length)} changes tracked</span>
  <h1>AI Tool <em>Price Watch</em></h1>
  <p>Check here before you choose a free AI tool. Every time we re-check a tool against its official docs and something about its cost changes, it shows up here: a new card requirement, a paid API key it now needs, a changed free plan or license, or a tool leaving the list.</p>
  <p class="cat-how">Monthly transparency reports: ${monthLinks()}</p>
  <p class="cat-how"><a href="/feeds/changes.xml">Follow Price Watch in any feed reader</a> (no email needed) · Or get an email for one tool: open its page and press <b>Email me when it changes</b> · <a href="/ai-freedom-index/">AI Freedom Index</a></p>
</section>
<section class="about" aria-labelledby="pw-sum-h">
  <h2 id="pw-sum-h">So far</h2>
  <ul>
    <li>Now need a card: <b>${count('Now needs a card')}</b> · No longer need a card: <b>${count('No longer needs a card')}</b></li>
    <li>Now need a paid service: <b>${count('Now needs a paid service to work')}</b> · No longer do: <b>${count('No longer needs a paid service')}</b></li>
    <li>Free plan changed: <b>${count('Free plan changed')}</b> · License changed: <b>${count('License changed')}</b> · Left the list: <b>${count("Removed from OpenOrbia's list")}</b></li>
  </ul>
</section>
<section class="about" aria-labelledby="pw-list-h">
  <h2 id="pw-list-h">Cost changes, newest first</h2>
  ${money.length ? `<ul>${money.map(item).join('')}</ul>` : '<p>No cost changes recorded yet.</p>'}
</section>
${added.length ? `<section class="about" aria-labelledby="pw-new-h">
  <h2 id="pw-new-h">New on the list</h2>
  <ul>${added.map(a => `<li><time datetime="${esc(a.date)}">${esc(dayLabelLong(noon(a.date)))}</time> · ${link(a)}</li>`).join('')}</ul>
</section>` : ''}
${other.length ? `<section class="about" aria-labelledby="pw-other-h">
  <h2 id="pw-other-h">Other listing updates</h2>
  <details><summary>${number(other.length)} updates to the catch, setup or data facts, often clearer wording</summary>
  <ul>${other.map(item).join('')}</ul></details>
</section>` : ''}
<section class="about cat-more" aria-labelledby="pw-how-h">
  <h2 id="pw-how-h">How Price Watch works</h2>
  <p>Every tool's free facts are re-read against its official pricing page and docs at least every 3 months, and its docs are watched for changes weekly. When our listing changes, the old and new wording are kept in the <a href="/free-ai-index/changes/">Free AI Index change log</a>, and this page shows the ones about cost. A change means our listing changed after a check; we don't claim when or why the maker changed it. "Free plan changed" shows both wordings so you can judge; we don't call it better or worse.</p>
  <p class="tool-note">Spotted a pricing change we missed? <a href="/contact/">Tell us</a> with a link to the tool's pricing page. Free to quote with a link to this page.</p>
</section>`;
  return layout({
    title: 'AI Tool Price Watch: free plan changes | OpenOrbia',
    description: 'Which free AI tools now need a card or a paid API key, changed their free plan or license, or left the list. Checked against official docs.',
    path: PRICE_WATCH_PATH,
    body,
  });
}

export const priceWatchResponse = () => new Response(renderPriceWatch(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
