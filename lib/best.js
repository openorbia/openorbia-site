// /best/<job>/: "Free AI resume builders", "Free AI red-teaming tools" and the like. One page per job people search for, answering the
// question first and then showing every listed tool's checked facts side by side. Like /alternatives/ and /compare/, it is built only
// from the facts already on each tool (public/assets/tools.js, the same values its tool page shows), so a page never says anything a
// tool page does not. The tools are not ranked and no winner is picked: the order is "no card needed" first, then the Launch List
// order. A tool is listed when it has the page's TOPICS key (and the page's audience), is not a founder tool and is not kept off the
// homepage. test/best.test.js checks all of it.

import { esc, categoryName } from './html.js';
import { layout } from './layout.js';
import { SEC_NOTICE } from './tool-pages.js';
import { TOOLS, TOPICS } from '../public/assets/tools.js';
import { factRows, formatChecked, isTested, needsPaidService } from '../public/assets/facts.js';
import { altRows } from './alternatives.js';

const SITE = 'https://www.openorbia.com';
const NOT_CONFIRMED = 'Not confirmed';
const MAX_TOOLS = 10;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// slug, the page title (60 characters or fewer, with the site name), the heading, the job in a few words, the TOPICS key and audience
// (a tool category) that pick the tools, and one line on who it is for
export const BEST = [
  { slug: 'free-ai-resume-builders', title: 'Free AI resume builders, checked', h1: 'Free AI <em>resume builders</em>', job: 'writing and tailoring a resume', topic: 'resume', audience: 'job',
    who: 'job seekers who want a resume builder or ATS check without a subscription' },
  { slug: 'free-ai-red-teaming-tools', title: 'Free AI red-teaming tools, checked', h1: 'Free AI <em>red-teaming</em> and LLM testing tools', job: 'testing AI apps for jailbreaks and other weaknesses', topic: 'llm-testing', audience: 'sec',
    who: 'security teams and developers who test language-model apps before they ship' },
  { slug: 'private-ai-chat-assistants', title: 'Private AI chat assistants, free and checked', h1: 'Private AI <em>chat assistants</em>', job: 'chatting with AI models in an app you control', topic: 'chat', audience: 'biz',
    who: 'people who want an AI chat app that runs on their own computer or server' },
  { slug: 'free-workflow-automation-software', title: 'Free workflow automation software, checked', h1: 'Free <em>workflow automation</em> software', job: 'automating tasks between your apps', topic: 'automation', audience: 'biz',
    who: 'small businesses that want to automate work without paying per task' },
  { slug: 'free-ai-interview-practice-tools', title: 'Free AI interview practice tools, checked', h1: 'Free AI <em>interview practice</em> tools', job: 'practicing for job interviews', topic: 'interview', audience: 'job',
    who: 'job seekers who want mock interviews and feedback without a paid coaching plan' },
  { slug: 'free-ai-agent-platforms', title: 'Free AI agent platforms, checked', h1: 'Free AI <em>agent platforms</em>', job: 'building AI agents and apps', topic: 'agents', audience: 'biz',
    who: 'developers and small teams who want to build agents without a paid platform' },
  // added 2026-12-03 from Search Console (28 days to Dec 1): "self hosted ai (platform)" was the biggest topic, with about 300 impressions
  // and no clicks; "free ai job search" and "free soc tools" also showed up. `topics` picks tools with any of several TOPICS keys, and
  // `setup` keeps only tools whose checked Setup fact is that value ("Install & self-host").
  { slug: 'free-self-hosted-ai-platforms', title: 'Free self-hosted AI platforms, checked', h1: 'Free <em>self-hosted</em> AI platforms', job: 'running AI chat, agents and workflows on your own server', topics: ['agents', 'automation', 'chatbot-builder', 'chat'], setup: 'Install & self-host', audience: 'biz',
    who: 'small teams and developers who want to run AI platforms on their own server instead of paying for a hosted one' },
  { slug: 'free-ai-job-search-tools', title: 'Free AI job search tools, checked', h1: 'Free AI <em>job search</em> tools', job: 'finding and tracking job openings', topic: 'job-search', audience: 'job',
    who: 'job seekers who want to search for jobs and track applications without a paid plan' },
  { slug: 'free-soc-tools', title: 'Free SOC and alert triage tools, checked', h1: 'Free <em>SOC</em> and alert triage tools', job: 'running a security operations center and triaging alerts', topic: 'soc', audience: 'sec',
    who: 'security teams who want open-source tools for security operations and alert triage' },
].map(p => ({ ...p, tools: bestTools(p) }));

const topicsOf = p => p.topics || [p.topic];

function bestTools({ topic, topics, setup, audience }) {
  const rank = t => (t.facts.cardRequired === 'no' ? 0 : t.facts.cardRequired === 'unknown' ? 1 : 2);
  const keys = topics || [topic];
  return TOOLS.filter(t => (TOPICS[t.slug] || []).some(k => keys.includes(k)) && (!setup || t.facts.setup === setup) && (!audience || t.category === audience) && !t.founder && t.facts.featureOnHomepage !== false)
    .map((t, i) => [t, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).slice(0, MAX_TOOLS).map(([t]) => t);
}

export const bestBySlug = slug => BEST.find(p => p.slug === slug) || null;
export const bestHref = p => `/best/${p.slug}/`;
export const BEST_PATHS = BEST.map(bestHref);
export const bestListing = tool => BEST.filter(p => p.tools.some(t => t.slug === tool.slug));

const plain = h => h.replace(/<[^>]+>/g, '');

// The date this page was last true: the newest lastChecked among its tools. null when none of them has a real date.
export const bestChecked = p => p.tools.map(t => t.facts.lastChecked).filter(d => ISO_DATE.test(d || '')).sort().pop() || null;

// The answer, in a sentence or two, from the counts of the checked facts only. It is shown on the page and is the answer in the FAQ markup.
export function bestAnswer(p) {
  const n = p.tools.length, count = pred => p.tools.filter(pred).length;
  const noCard = p.tools.filter(t => t.facts.cardRequired === 'no'), yes = count(t => t.facts.cardRequired === 'yes'), unknown = count(t => t.facts.cardRequired === 'unknown');
  const local = count(t => t.localAI), paid = count(t => needsPaidService(t.facts));
  const names = list => list.map(t => t.name).join(', ');
  const cardPart = noCard.length === n ? `All ${n} need no card to start, according to their official docs.`
    : `${noCard.length} of ${n} need no card to start according to their official docs (${names(noCard)})${yes ? `; ${yes} ${yes === 1 ? 'asks' : 'ask'} for a card` : ''}${unknown ? `; ${unknown} ${unknown === 1 ? 'is' : 'are'} not confirmed` : ''}.`;
  const extras = [local ? `${local} of ${n} ${local === 1 ? 'works' : 'work'} with local AI` : '', paid ? `${paid} of ${n} ${paid === 1 ? 'needs' : 'need'} a paid service for some features` : ''].filter(Boolean);
  return `OpenOrbia lists ${n} free tools for ${p.job}. ${cardPart}${extras.length ? ` ${extras.join('; ')}.`.replace(/^ (\w)/, (m, c) => ` ${c.toUpperCase()}`) : ''} The catch for each is below.`;
}

// the page title as search results show it, with the site name; 60 characters or fewer
export const bestTitle = p => `${p.title} | OpenOrbia`;

export const bestDescription = p => {
  const base = `${p.tools.length} free tools for ${p.job}, side by side: free tier, card, where your data goes and the catch, checked against official docs.`;
  return base.length <= 158 ? base : `${p.tools.length} free tools for ${p.job}: free tier, card, your data and the catch, checked against official docs.`;
};

export function bestJsonLd(p) {
  const url = SITE + bestHref(p), modified = bestChecked(p);
  return [{
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': `${url}#page`, url, name: plain(p.h1), description: bestDescription(p), isPartOf: { '@id': `${SITE}/#website` }, ...(modified ? { dateModified: modified } : {}) },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Guides', item: `${SITE}/guides/` },
        { '@type': 'ListItem', position: 2, name: plain(p.h1), item: url },
      ] },
      { '@type': 'ItemList', name: plain(p.h1), url, numberOfItems: p.tools.length,
        itemListElement: p.tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${SITE}/tool/${t.slug}/` })) },
    ],
  }, {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: [{ '@type': 'Question', name: `Which ${plain(p.h1).replace(/^Free /, 'free ').replace(/^Private /, 'private ')} need no card?`, acceptedAnswer: { '@type': 'Answer', text: bestAnswer(p) } }],
  }];
}

const source = url => { try { const u = new URL(url); return `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`; } catch { return url; } };

export function renderBest(p) {
  const checked = bestChecked(p), others = BEST.filter(o => o.slug !== p.slug);
  const rows = p.tools.map(t => {
    const r = Object.fromEntries(altRows(t));
    const srcs = (t.facts.sources || []).filter(u => String(u).startsWith('https://'));
    return `<tr><th scope="row"><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a><span class="alt-d">${esc(t.license || NOT_CONFIRMED)}${t.localAI ? ' · works with local AI' : ''}</span></th>
<td data-label="Free tier">${esc(r['Free tier'])}</td><td data-label="Card">${esc(r['Card required'])}</td><td data-label="Your data">${esc(r['Your data'])}</td><td data-label="The catch">${esc(r['The catch'])}</td>
<td data-label="Checked"><div>${esc(formatChecked(t.facts.lastChecked) || NOT_CONFIRMED)}${isTested(t.facts) ? '<br>hands-on tested' : ''}${srcs.length ? `<br>${srcs.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(source(u))}</a>`).join(', ')}` : ''}</div></td></tr>`;
  }).join('\n');
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/guides/">Guides</a><span aria-hidden="true">/</span><span>${plain(esc(plain(p.h1)))}</span></nav>
<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${p.tools.length} free tools · ${esc(categoryName(p.tools[0].category))}</span>
  <h1>${p.h1}</h1>
  <p>${esc(bestAnswer(p))}</p>
  <p class="cat-how">For ${esc(p.who)}. We don't rank them or pick a winner: the right one depends on your setup.${checked ? ` Facts last checked ${esc(formatChecked(checked))}.` : ''}</p>
</section>
${p.audience === 'sec' ? SEC_NOTICE : ''}
<section class="about" aria-labelledby="best-h">
  <h2 id="best-h">The tools, side by side</h2>
  <div class="dir-table-wrap best-wrap"><table class="dir-table best-table">
<thead><tr><th scope="col">Tool</th><th scope="col">Free tier</th><th scope="col">Card</th><th scope="col">Your data</th><th scope="col">The catch</th><th scope="col">Checked</th></tr></thead>
<tbody>
${rows}
</tbody></table></div>
  <p class="tool-note">Every cell is the value on that tool's own page, read from its official docs. A fact the docs do not state says "${NOT_CONFIRMED}". <a href="/how-we-check/">How we check tools</a> · <a href="/compare/">Compare tools</a></p>
</section>
<section class="about cat-more" aria-labelledby="more-h">
  <h2 id="more-h">More free tools by job</h2>
  <ul>${others.map(o => `<li><a href="${bestHref(o)}">${esc(plain(o.h1))}</a></li>`).join('')}<li><a href="/alternatives/zapier/">Free alternatives to Zapier</a></li><li><a href="/tools/">All free AI tools</a></li></ul>
</section>`;
  return layout({ title: bestTitle(p), description: bestDescription(p), path: bestHref(p), body, jsonLd: bestJsonLd(p) });
}

const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' };

export function bestResponse({ params }) {
  const p = bestBySlug(String(params?.slug ?? '').replace(/\/+$/, ''));
  if (p) return new Response(renderBest(p), { status: 200, headers: HEADERS });
  const body = layout({ title: 'Page not found | OpenOrbia', description: 'This page is not on OpenOrbia.', path: '/tools/', noindex: true,
    body: '<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That page <em>is not here</em>.</h1>\n<p>Browse <a href="/tools/">all tools</a>.</p></section>' });
  return new Response(body, { status: 404, headers: { ...HEADERS, 'cache-control': 'no-store' } });
}

// Used by the tests: at least three real tools, all with the page's topic and audience, none a founder tool or kept off the homepage
export const bestIsValid = p => p.tools.length >= 3 && p.tools.length <= MAX_TOOLS && p.tools.every(t => TOOLS.includes(t))
  && p.tools.every(t => (TOPICS[t.slug] || []).some(k => topicsOf(p).includes(k)) && (!p.setup || t.facts.setup === p.setup) && t.category === p.audience && !t.founder && t.facts.featureOnHomepage !== false)
  && /^[a-z0-9-]+$/.test(p.slug) && bestTitle(p).length <= 60 && new Set(p.tools.map(t => t.slug)).size === p.tools.length;
