// /why-openorbia/: how OpenOrbia is different (founder's request, 2026-12-28, to stand out among AI directories and launch sites).
//
// Deliberately no claims about any other site: a named comparison would need every fact checked against that site's own pages and
// kept current. Instead, the questions worth asking of ANY AI directory, each with OpenOrbia's own answer and a link to where the site
// shows it. Every answer is one the rest of the site already makes (How we check, Verified Free, lib/money.js, How voting works), and
// every number is counted from the Launch List, so the page can't go stale or claim more than the site does.

import { esc } from './html.js';
import { layout } from './layout.js';
import { TOOLS } from '../public/assets/tools.js';
import { listMetrics, DATA_VERSION, METRIC_LABELS } from './metrics.js';
import { MONEY_SUMMARY } from './money.js';
import { ENTRIES } from './free-ai-index.js';

const SITE = 'https://www.openorbia.com';
export const TAGLINE = 'Free AI tools, verified. The catch, spelled out. Rankings nobody can buy.';

// [question, why it matters, OpenOrbia's answer, link, link text]
export const QUESTIONS = [
  ['Is “free” checked, or just claimed?', 'A “free” label often means a trial, a card at sign-up or a plan that ends.',
    'Every tool is checked against its official docs, license and pricing before it is listed. Open source or a real free plan only: no trials, no card to sign up.', '/verified-free/', 'The Verified Free standard'],
  ['Does it tell you the catch?', 'The limit you find after an hour of setup is the one that costs you.',
    'Each tool page names the biggest catch, what needs a paid API key, and where your data goes. Where the docs don’t say, we write “Not confirmed” instead of guessing.', '/how-we-check/', 'How we check tools'],
  ['Can money buy a rank, a vote or a search position?', 'Paid spots look like recommendations.',
    MONEY_SUMMARY, '/about/#paid-h', 'What’s paid, and what isn’t'],
  ['Does it earn a commission when you sign up?', 'A commission on a sign-up is a reason to recommend a tool.',
    'No. Every link to a tool is a plain link with no commission, and a test in the site’s code fails if a referral or commission link is ever added.', '/how-we-check/', 'Our promise'],
  ['Can you see when it was checked, and what changed?', 'Free plans change. A list checked once goes quietly wrong.',
    'Every tool shows the date it was last checked, and every change to a listing is dated and published as open data.', '/free-ai-index/changes/', 'Every change, dated'],
  ['Can you check the rankings yourself?', 'A ranking you can’t inspect is an ad you can’t see.',
    'Launch Week voting is one upvote per person per launch, the method is published, and the final results stay up for good.', '/how-voting-works/', 'How voting works'],
  ['Is the data open?', 'Open data lets anyone check the claims, not just trust them.',
    'The full list is open: a free JSON API, an MCP server for AI assistants, open stats, and the site’s own code on GitHub.', '/developers/', 'The free API and MCP server'],
];

// Real catches, shown the way every tool page shows them: what the tool calls free, then what OpenOrbia adds. Pulled from the Launch
// List at build time, so they change when the facts do (test/why-openorbia.test.js checks each still has a catch and a date).
export const EXAMPLE_SLUGS = ['notta', 'read-ai', 'udio', 'krea'];
const DAY = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export function examples() {
  return EXAMPLE_SLUGS.map(slug => TOOLS.find(t => t.slug === slug)).filter(t => t && t.facts && t.facts.catch && t.facts.freeTier && t.facts.lastChecked && (t.facts.sources || [])[0]);
}
// every dated change to the list: tools added, removed and changed, across all versions of the Free AI Index
export function changeCount() {
  return ENTRIES.reduce((n, e) => n + (e.added || []).length + (e.removed || []).length + (e.changed || []).length, 0);
}

export function renderWhy() {
  const total = TOOLS.length;
  const m = listMetrics();
  const rows = QUESTIONS.map(([q, why, answer, href, label]) => `<tr><th scope="row">${esc(q)}<small>${esc(why)}</small></th><td>${esc(answer)} <a href="${esc(href)}">${esc(label)}</a></td></tr>`).join('\n      ');
  const body = `<div class="hwc why">
  <section class="tp-hero" aria-labelledby="why-h">
    <div class="tp-floor" aria-hidden="true"></div>
    <span class="badge"><i></i>Why OpenOrbia</span>
    <h1 id="why-h">How OpenOrbia is <em>different</em>.</h1>
    <p class="hwc-sub"><b>${esc(TAGLINE)}</b> There are many good places to see every AI tool that exists. OpenOrbia is for the moment you need one that is really free, and want to know the catch before you start.</p>
  </section>

  <ul class="ab-stats" aria-label="OpenOrbia in numbers">
    <li><b>${total}</b><span>AI tools listed, each checked against its official docs</span></li>
    <li><b>${m.runsFree}</b><span>${esc(METRIC_LABELS.runsFree)}</span></li>
    <li><b>${changeCount()}</b><span>dated changes to listings, published as open data</span></li>
    <li><b>${ENTRIES.length}</b><span>versions of the list since ${esc(DAY(ENTRIES[0].date))}, each one public</span></li>
  </ul>
  <p class="tool-note ab-asof">Numbers from the list of ${esc(DATA_VERSION)}.</p>

  <section class="hwc-sec" aria-labelledby="ex-h">
    <h2 id="ex-h">The catch, spelled out</h2>
    <p>“Free” on its own tells you little. Here is what four tools offer for free, and the catch we write next to it, from their own pricing pages.</p>
    <ul class="why-ex">
      ${examples().map(t => `<li><a href="/tool/${esc(t.slug)}/"><b>${esc(t.name)}</b></a><p><span>Free</span>${esc(t.facts.freeTier)}</p><p class="why-catch"><span>The catch</span>${esc(t.facts.catch)}</p><small>Checked ${esc(DAY(t.facts.lastChecked))} against <a href="${esc(t.facts.sources[0])}" rel="noopener" target="_blank">its pricing page ↗</a></small></li>`).join('\n      ')}
    </ul>
  </section>

  <section class="hwc-sec" aria-labelledby="ask-h">
    <h2 id="ask-h">Seven questions to ask any AI directory</h2>
    <p>Ask them of any list of AI tools, this one included. Here is how OpenOrbia answers each one, with the page that shows it.</p>
    <div class="dir-table-wrap"><table class="dir-table why-table">
      <thead><tr><th scope="col">The question</th><th scope="col">OpenOrbia’s answer</th></tr></thead>
      <tbody>
      ${rows}
      </tbody>
    </table></div>
  </section>

  <section class="hwc-sec ab-card" aria-labelledby="makers-h">
    <h2 id="makers-h">For makers</h2>
    <p>Launching is free, and a launch lasts a whole week, not a day: Monday to Sunday, with a maker kit (ready-to-post text, a launch card and a live badge that shows your rank), a results page and the Hall of Fame for the top 3 in each audience. Only tools that pass the free-tier check can launch, so you are seen next to tools people can really use.</p>
    <p><a class="btn pri" href="/submit/">Launch your tool free</a> <a class="btn ghost" href="/makers/">How launching works</a></p>
  </section>

  <p class="back"><a href="/tools/">← Explore free AI tools</a> · <a href="/about/">About OpenOrbia</a> · <a href="/how-we-check/">How we check tools</a></p>
</div>`;
  return layout({
    title: 'Why OpenOrbia: free AI tools, verified, no paid rankings | OpenOrbia',
    description: `How OpenOrbia is different: ${total} AI tools checked as really free against their official docs, the catch spelled out, and rankings nobody can buy.`,
    path: '/why-openorbia/',
    image: `${SITE}/og/why-openorbia.png`,
    imageAlt: `OpenOrbia: ${TAGLINE}`,
    body,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'WebPage', '@id': `${SITE}/why-openorbia/#page`, url: `${SITE}/why-openorbia/`,
      name: 'How OpenOrbia is different', isPartOf: { '@id': `${SITE}/#website` },
    },
  });
}

export const whyResponse = () => new Response(renderWhy(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
