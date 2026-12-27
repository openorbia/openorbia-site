// /about/: what OpenOrbia is, who it is for, the promise (the PLEDGE on How we check), how tools are checked,
// who runs it and how to reach us. Every number is counted from the Launch List, so the page never goes stale; every claim is one
// the rest of the site already makes (How we check, How voting works, the footer).

import { esc } from './html.js';
import { layout } from './layout.js';
import { CONTACT_EMAIL, SOCIAL, FOUNDER, COMMUNITY, COMMUNITY_OPEN } from './footer.js';
import { MAIN_CATEGORIES } from './categories.js';
import { TOOLS, FOR_OPTIONS } from '../public/assets/tools.js';
import { listMetrics, runsFreeSentence, DATA_VERSION, METRIC_LABELS } from './metrics.js';
import { FIRST_LAUNCH_WEEK } from './site.js';
import { ASK_AI_HTML } from './ask-ai-section.js';
import { ORGANIZATION, WEBSITE } from './organization.js';
import { PRESS, pressDate } from './press.js';
import { hubCards } from './guides.js';
import { checksListHtml } from './how-we-check.js';
import { starStats } from './stars.js';
import STARS from '../data/stars.json' with { type: 'json' };

const SITE = 'https://www.openorbia.com';
const LAUNCH_EMAIL = 'launch@openorbia.com';

export function aboutJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'AboutPage', '@id': `${SITE}/about/#page`, url: `${SITE}/about/`, name: 'About OpenOrbia',
        isPartOf: { '@id': `${SITE}/#website` }, about: { '@id': `${SITE}/#organization` }, mainEntity: { '@id': `${SITE}/#organization` } },
      ORGANIZATION,
      WEBSITE,
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'OpenOrbia', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'About', item: `${SITE}/about/` },
      ] },
    ],
  };
}

// the Trust section (2026-12-02): the pages that show how OpenOrbia checks tools, in one place
export const TRUST_PAGES = [
  { href: '/how-we-check/', title: 'How we check tools', text: 'The five checks every tool gets, from its official docs.' },
  { href: '/verified-free/', title: 'Verified Free standard', text: 'What a tool must meet to be called free on OpenOrbia.' },
  { href: '/free-ai-index/', title: 'Free AI Index', text: 'Every listing and every change to it, dated, as open data.' },
  { href: '/stats/', title: 'Open stats', text: 'The numbers behind the site, counted live from our own data.' },
];

export function renderAbout() {
  const total = TOOLS.length;
  const m = listMetrics();
  const free = m.runsFree;
  const stats = starStats(TOOLS, STARS);
  const audiences = Object.values(FOR_OPTIONS).map(a => a.toLowerCase());
  const who = `${audiences.slice(0, -1).join(', ')} and ${audiences.at(-1)}`;
  const founderLink = FOUNDER.href.startsWith('/') ? `<a href="${FOUNDER.href}">${esc(FOUNDER.name)}</a>`
    : `<a href="${esc(FOUNDER.href)}" rel="me noopener" target="_blank">${esc(FOUNDER.name)}</a>`;
  const body = `<div class="hwc">
  <section class="tp-hero about-hero" aria-labelledby="about-h">
    <div class="tp-floor" aria-hidden="true"></div>
    <span class="badge"><i></i>About</span>
    <h1 id="about-h">About <em>OpenOrbia</em>.</h1>
    <p class="hwc-sub">OpenOrbia is a free AI tools discovery platform that verifies what is genuinely free, explains the limitations, and gives makers a free place to launch their AI products.</p>
  </section>

  <ul class="ab-stats" aria-label="OpenOrbia in numbers">
    <li><b>${total}</b><span>AI tools listed, each checked against its official docs</span></li>
    <li><b>${free}</b><span>${METRIC_LABELS.runsFree}</span></li>
    <li><b>${MAIN_CATEGORIES.length}</b><span>categories, plus pages for ${audiences.length} audiences</span></li>
    <li><b>${stats.label}</b><span>GitHub stars across the listed tools, as counted by GitHub${stats.checked ? `, checked ${esc(stats.checked)}` : ''}</span></li>
  </ul>
  <p class="tool-note ab-asof">Numbers from the list of ${esc(DATA_VERSION)}, the latest <a href="/free-ai-index/">Free AI Index</a> version. ${esc(runsFreeSentence(m))}.</p>

  <section class="hwc-sec ab-card" aria-labelledby="why-h">
    <h2 id="why-h">Why OpenOrbia exists</h2>
    <p>Finding free AI tools should not mean wasting hours discovering that a tool needs a paid subscription, an API key or a credit card. OpenOrbia makes those limits visible before you commit: what is really free, what it needs, where your data goes and the biggest catch.</p>
  </section>

  <section class="hwc-sec" aria-labelledby="what-h">
    <h2 id="what-h">What you'll find here</h2>
    <ul class="mk-list ab-find">
      <li><a href="/tools/">All tools</a>: ${total} AI tools that are open source or have a real free plan, with no trial and no card to sign up. Any paid service a tool needs is shown up front. ${esc(runsFreeSentence(m))}.</li>
      <li><a href="/launches/">Launch Week</a>: new free tools launch every Monday, and the community upvotes them until Sunday. The top 3 for each audience (small businesses, job seekers, security teams and developers) go into the <a href="/hall-of-fame/">Hall of Fame</a>.</li>
      <li><a href="/tools/">${MAIN_CATEGORIES.length} categories</a> and pages for ${esc(who)}.</li>
      <li><a href="/guides/">Guides</a>: compare tools, check free AI APIs, see whether a model runs on your PC, and find free alternatives to paid tools.</li>
      <li><a href="/request/">Find my free setup</a>: tell us the task, and we reply with a free setup from tools we've checked.</li>
      <li>Open data: the <a href="/free-ai-index/">Free AI Index</a>, <a href="/stats/">open stats</a> and a <a href="/developers/">free JSON API</a>.</li>
    </ul>
  </section>

  <section class="hwc-sec ab-promise" aria-labelledby="promise-h">
    <h2 id="promise-h">Our promise</h2>
    <p class="pledge">Zero pay-to-play rankings. Every tool must pass our free-tier verification before it can ever be listed or featured. No affiliate links.</p>
    <p>A tool never pays to be listed, to launch or to rank. Launching is free, and nobody can buy a rank or a vote. A listed tool can get a labeled <a href="/how-we-check/#promoted-h">Promoted spotlight</a>. <a href="/how-voting-works/">How voting works</a></p>
    <p>Two things are paid. <a href="/directories/">Directory submissions</a> are an optional, separate service where we submit a maker's product to other launch sites and directories; it never affects an OpenOrbia listing, launch eligibility, ranking or votes. Launchpad Boost is a 7-day homepage spotlight labeled Promoted; it never changes a check result, rank or vote either.</p>
  </section>

  <section class="hwc-sec ab-card" id="paid" aria-labelledby="paid-h">
    <h2 id="paid-h">What's paid, and what isn't</h2>
    <h3>Paid, optional and always labeled</h3>
    <ul>
      <li><b>Launchpad Boost</b>: a 7-day spotlight row on the homepage, labeled Promoted, for a tool that is already listed and passed the same free-tier check as every other tool. It is a placement, not a rank: it never changes a launch's rank, votes or Hall of Fame place, and it is never shown as a recommendation. <a href="/how-we-check/#promoted-h">How Promoted works</a></li>
      <li><b>Directory submissions</b>: a separate service where we submit a maker's product to other sites. It has no effect on anything on OpenOrbia.</li>
    </ul>
    <h3>Never for sale</h3>
    <ul>
      <li>Being listed, launching, or a Launch Week slot</li>
      <li>A rank, an upvote, a Hall of Fame place or a homepage "featured" pick</li>
      <li>A check result: a Free fact, a catch, the Verified Free standard, the Transparency Badge or an AI Freedom Index grade</li>
      <li>What our research says about a tool</li>
    </ul>
    <p class="tool-note">Badges for makers (the Featured and Live badges) are free and never change a result.</p>
  </section>

  <section class="hwc-sec ab-card" aria-labelledby="check-h">
    <h2 id="check-h">How we check tools</h2>
    <p>For every tool we read its license, its official docs and pricing, and its recent activity, then write down what a new user really gets for free, what it needs, where your data goes and the biggest catch. Every fact links to its source, and every tool shows the date we last checked it. Where the docs don't say, we write "Not confirmed" instead of guessing. <a href="/how-we-check/">How we check tools</a></p>
    ${checksListHtml()}
  </section>

  <section class="hwc-sec" id="trust" aria-labelledby="trust-h">
    <h2 id="trust-h">Trust and transparency</h2>
    <p>How every fact on OpenOrbia is checked, the standard a tool must meet, and the data behind it, open for anyone to check.</p>
    ${hubCards(TRUST_PAGES, 'Trust and transparency')}
  </section>

  <section class="hwc-sec ab-card" aria-labelledby="who-h">
    <h2 id="who-h">Who runs OpenOrbia</h2>
    <p>OpenOrbia was founded by ${founderLink} in 2026. The first Launch Week opened on ${esc(new Date(`${FIRST_LAUNCH_WEEK.date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }))}. A tool built by the founder is labeled as such everywhere it appears, and is kept off the Launch Week leaderboard. <a href="/how-we-check/#founder-h">Details</a></p>
      ${PRESS.length ? `<p>Featured in:</p>
    <ul class="mk-list">
      ${PRESS.map(a => `<li><b>${esc(a.outlet)}</b>: <a href="${esc(a.url)}" rel="noopener" target="_blank">${esc(a.title)}</a>, ${esc(pressDate(a.date))}</li>`).join('\n      ')}
    </ul>` : ''}
  </section>

  ${ASK_AI_HTML}

  <section class="hwc-sec" aria-labelledby="contact-h">
    <h2 id="contact-h">Get in touch</h2>
    <ul class="mk-list">
      <li>Questions and ideas: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></li>
      <li>Launches and corrections to a listing: <a href="mailto:${LAUNCH_EMAIL}">${LAUNCH_EMAIL}</a></li>
      ${COMMUNITY_OPEN ? `<li>Community: <a href="${COMMUNITY.href}" rel="noopener" target="_blank">GitHub Discussions</a></li>` : ''}
      <li>Follow OpenOrbia on <a href="${SOCIAL.x.href}" rel="me noopener" target="_blank">X</a>, <a href="${SOCIAL.linkedin.href}" rel="me noopener" target="_blank">LinkedIn</a> and <a href="${SOCIAL.github.href}" rel="me noopener" target="_blank">GitHub</a></li>
    </ul>
  </section>

  <p class="back"><a href="/tools/">← Browse all tools</a> · <a href="/submit/">Submit a tool</a> · <a href="/contact/">Contact</a></p>
</div>`;
  return layout({
    title: 'About OpenOrbia: free AI tools, checked, no paid rankings',
    description: `OpenOrbia lists ${total} free AI tools checked against their official docs, with new launches every Monday. No paid rankings.`,
    path: '/about/',
    body,
    jsonLd: aboutJsonLd(),
    modules: ['ask-ai.js'],   // the Ask AI picker (moved here from the homepage 2026-12-02)
  });
}

export const aboutResponse = () => new Response(renderAbout(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
