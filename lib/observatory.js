// /observatory/: the OpenOrbia AI Transparency Observatory (founder's request, 2026-12-26). One dashboard over everything OpenOrbia
// already measures, so the research reads as one public resource: the list's numbers now, this month's verified changes, the latest
// cost changes, the research headlines, and where to explore further. Every number comes from the module that owns it (the Free AI
// Index history, Price Watch, the monthly report, OpenOrbia Research), with its date. What is not tracked yet is said plainly.

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { priceEvents } from './price-watch.js';
import { monthReport, reportMonths, monthPath, monthName } from './monthly-report.js';
import { headlines, allTally } from './research.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };

export const OBS_PATH = '/observatory/';

export const NOT_TRACKED = ['Exact prices and usage limits', 'Privacy policy and terms changes', 'API access terms', 'Which countries or regions a tool is available in'];

export const EXPLORE = [
  ['/ai-freedom-index/', 'AI Freedom Index', 'Every tool graded on five freedoms, with CSV and JSON'],
  ['/research/', 'OpenOrbia Research', 'Findings, category numbers, charts and embeddable statistics'],
  ['/price-watch/', 'Price Watch', 'Every cost change, newest first, with a feed'],
  ['/time-machine/', 'AI Time Machine', 'The list and each tool\'s facts on any past date'],
  ['/dependencies/', 'AI Dependency Map', 'Which AI providers the tools depend on, from their docs'],
  ['/free-ai-index/', 'Free AI Index', 'Every version of the list and what changed'],
  ['/stats/', 'Open stats', 'Launches, upvotes and visits sent to tools'],
  ['/developers/', 'Free API and MCP server', 'Use the data in your own apps'],
];

export function renderObservatory() {
  const last = HISTORY.entries[HISTORY.entries.length - 1], c = last.counts;
  const month = reportMonths()[0], r = month ? monthReport(month) : null;
  const latest = priceEvents().filter(e => e.kind === 'money').slice(0, 5);
  const tile = (n, label) => `<li><b>${n}</b><span>${label}</span></li>`;
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Observatory · list of ${esc(last.date)}</span>
  <h1>The AI Transparency <em>Observatory</em></h1>
  <p>A public, continuously updated view of how free and how transparent free AI tools are: what they need, what changed, and who they depend on. Every number is checked against the tools' official docs.</p>
</section>
<section class="about" aria-labelledby="ob-now-h">
  <h2 id="ob-now-h">Right now</h2>
  <ul class="ab-stats" aria-label="The list right now">
    ${tile(number(c.tools), 'free AI tools listed')}
    ${tile(c.card.no, 'need no payment card')}
    ${tile(c.paidService.required, 'need a paid service or key')}
    ${tile(c.openSource, 'are open source')}
  </ul>
  <p class="tool-note">From the list of ${esc(last.date)}. ${c.paidService.none} need no paid service at all and ${c.paidService.optional} offer one only as an option. ${c.card.notConfirmed} tools' docs don't say whether a card is needed.</p>
</section>
${r ? `<section class="about" aria-labelledby="ob-month-h">
  <h2 id="ob-month-h">${esc(monthName(month))} so far</h2>
  <ul>
    <li>New requirements (card or paid service): <b>${r.tighter}</b> · Requirements dropped: <b>${r.looser}</b></li>
    <li>Free plan changes: <b>${r.sections.find(s => s.id === 'free').items.length}</b> · License changes: <b>${r.sections.find(s => s.id === 'license').items.length}</b> · Left the list: <b>${r.sections.find(s => s.id === 'left').items.length}</b> · Newly listed: <b>${number(r.added.length)}</b></li>
  </ul>
  <p><a href="${monthPath(month)}">The full ${esc(monthName(month))} report</a></p>
</section>` : ''}
<section class="about" aria-labelledby="ob-latest-h">
  <h2 id="ob-latest-h">Latest cost changes</h2>
  ${latest.length ? `<ul>${latest.map(e => `<li><time datetime="${esc(e.date)}">${esc(e.date)}</time> · <b>${esc(e.name)}</b>: ${esc(e.headline)}</li>`).join('')}</ul>` : '<p>None recorded yet.</p>'}
  <p><a href="/price-watch/">All changes on Price Watch</a></p>
</section>
<section class="about" aria-labelledby="ob-find-h">
  <h2 id="ob-find-h">Research findings</h2>
  <ul>${headlines(allTally()).slice(0, 3).map(h => `<li>${esc(h.text)}.</li>`).join('')}</ul>
  <p class="tool-note">Graded tools exclude the founder's own. <a href="/research/">More findings, charts and embeds</a></p>
</section>
<section class="about" aria-labelledby="ob-explore-h">
  <h2 id="ob-explore-h">Explore</h2>
  <ul>${EXPLORE.map(([href, name, what]) => `<li><a href="${href}">${esc(name)}</a>: ${esc(what)}</li>`).join('')}</ul>
</section>
<section class="about cat-more" aria-labelledby="ob-not-h">
  <h2 id="ob-not-h">Not tracked yet</h2>
  <p>We only show what we can check against official docs. These are not tracked yet, so the Observatory doesn't show them:</p>
  <ul>${NOT_TRACKED.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  <p class="tool-note">How every fact is checked: <a href="/how-we-check/">How we check</a>. Press: <a href="/press/">press center</a>.</p>
</section>`;
  return layout({
    title: 'AI Transparency Observatory: free AI tools, tracked | OpenOrbia',
    description: `A live view of ${c.tools} free AI tools: card and paid-service requirements, cost changes, dependencies and research, checked against official docs.`,
    path: OBS_PATH,
    body,
  });
}

export const observatoryResponse = () => new Response(renderObservatory(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
