// /free-to-try/: AI tools whose free part runs out (one-time credits, a set number of uses, a time-limited trial) or that need a
// card. They are kept apart from the Launch List and Launch Week, which stay free: open source, or a free plan that keeps working
// with no trial and no card to sign up. Any paid service a tool needs is shown up front. Tools here are not in the weekly launches or the voting.
//
// The same rule as the rest of the site: only what the tool's own pricing or docs page says, linked on the row. A fact that page
// does not state is "Not confirmed", never a guess. A tool is added only after its maker has agreed and sent screenshots and a logo.
// While the list is empty the page is noindex and left out of the sitemap, so search engines never index an empty page.

import { esc } from './html.js';
import { layout } from './layout.js';

const SITE = 'https://openorbia.com';
export const NOT_CONFIRMED = 'Not confirmed';
export const OPENS_LABEL = 'Monday, Dec 7, 2026';

// category: 'biz' | 'job' | 'sec'. trial: what you get free, and how it runs out ("5 images, once"). after: what it costs after
// the free part ("From $9 a month"), or null if the official page does not say. card: 'no' | 'yes' | null (the page does not say).
// catch: one honest line. source: the tool's own pricing or docs page. checked: YYYY-MM-DD.
export const TRIALS = [];

const CATEGORY = { biz: 'Small businesses', job: 'Job seekers', sec: 'Security teams' };
const cardText = c => (c === 'no' ? 'No' : c === 'yes' ? 'Yes' : NOT_CONFIRMED);

export const isListed = () => TRIALS.length > 0;
export const FREE_TO_TRY_PATHS = TRIALS.length ? ['/free-to-try/'] : [];

export function freeToTryJsonLd() {
  const url = `${SITE}/free-to-try/`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Launch List', item: `${SITE}/launch-list/` },
        { '@type': 'ListItem', position: 2, name: 'Free to try', item: url },
      ] },
      { '@type': 'ItemList', name: 'Free to try: AI tools with a trial or credits', url, numberOfItems: TRIALS.length,
        itemListElement: TRIALS.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: t.url })) },
    ],
  };
}

function row(t) {
  return `<li><div class="alt api-row"><span><b>${esc(t.name)}</b> <span class="tg cat">${esc(CATEGORY[t.category] || '')}</span> <span class="tg paid">Trial: ${esc(t.trial)}</span>
  <span class="alt-d">${esc(t.what)}</span>
  <span class="alt-d"><span class="api-k">After the free part:</span> ${esc(t.after || `${NOT_CONFIRMED} on the official page`)}</span>
  <span class="alt-d"><span class="api-k">Card needed:</span> ${esc(cardText(t.card))}${t.card ? '' : ' (the official page does not say)'}</span>
  <span class="alt-d"><span class="api-k">The catch:</span> ${esc(t.catch)}</span>
  <a href="${esc(t.url)}" target="_blank" rel="noopener">Visit ${esc(t.name)} ↗</a> · <a class="api-src" href="${esc(t.source)}" target="_blank" rel="noopener">Pricing page ↗</a></span></div></li>`;
}

export function renderFreeToTry() {
  const listed = isListed();
  const list = listed
    ? `<ul class="alt-list">${TRIALS.map(row).join('')}</ul>`
    : `<p>The first tools arrive on ${esc(OPENS_LABEL)}. Until then, everything on OpenOrbia is on the free <a href="/launch-list/">Launch List</a>.</p>`;
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/launch-list/">Launch List</a><span aria-hidden="true">/</span><span>Free to try</span></nav>
<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${listed ? `${TRIALS.length} tools` : `Opens ${esc(OPENS_LABEL)}`}</span>
  <h1>Free to try: AI tools with a <em>trial</em></h1>
  <p>These AI tools let you start for free, but the free part runs out: one-time credits, a set number of uses or a time-limited trial. Each one shows exactly what you get free and what it costs after, from the tool’s own pricing page.</p>
  <p class="cat-how">Looking for tools that stay free? The <a href="/launch-list/">Launch List</a> and <a href="/launches/">Launch Week</a> only have open-source tools and free plans that keep working, with no trial and no card to sign up. Any paid service a tool needs is shown up front.</p>
</section>
<section class="alts cat-topic" aria-labelledby="try-h">
  <h2 id="try-h">Free to try</h2>
  ${list}
</section>
<section class="about cat-more" aria-labelledby="rule-h">
  <h2 id="rule-h">How this list is different</h2>
  <ul>
    <li><b>Free:</b> open source, or a free plan that keeps working with no trial and no card to sign up. Any paid service a tool needs is shown up front. These go on the Launch List and can launch in Launch Week.</li>
    <li><b>Free to try:</b> the free part runs out, or a card is needed. These are listed here only, with the trial shown on the card, and are not in the weekly launches or the voting.</li>
    <li>Every fact comes from the tool’s own pricing or docs page. Where that page doesn’t say something, we say “${NOT_CONFIRMED}”.</li>
  </ul>
  <p class="tool-note">Makers: if your tool has a trial or credits, <a href="/submit/">submit it</a> and we’ll list it here. If you add a free tier that keeps working, it can move to the Launch List. <a href="/how-we-check/">How we check</a></p>
</section>`;
  return layout({
    title: 'Free to try: AI tools with a free trial or credits | OpenOrbia',
    description: 'AI tools you can start for free, with the trial limit and the price after shown up front. Kept apart from OpenOrbia’s free Launch List.',
    path: '/free-to-try/',
    body,
    noindex: !listed,
    jsonLd: freeToTryJsonLd(),
  });
}

export const freeToTryResponse = () => new Response(renderFreeToTry(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
