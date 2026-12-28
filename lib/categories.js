// /category/<slug>/: one page for each of the four main categories in the footer site map (Productivity, Automation & AI, Careers,
// Security). No second category system: the topics and their search words are CATEGORY_LINKS in lib/footer.js, and a tool is listed
// under a topic when that same Launch List search finds it (matchesRow in public/assets/launch-filters.js). Each topic also says which
// Launch List audiences (biz, job, sec) it takes tools from, so a security scanner whose description mentions "chat" is not listed
// under Productivity. Tools that need a paid service are listed too, with the label, because these pages describe a kind of work rather
// than the runs-free default view.
//
// Small businesses, Job seekers and Security teams stay what they are: audience filters on the Launch List (?for=biz|job|sec).

import { esc } from './html.js';
import { layout } from './layout.js';
import { logo } from './pages.js';
import { toolCard } from './tool-card.js';
import { CATEGORY_LINKS } from './footer.js';
import { SEC_NOTICE } from './tool-pages.js';
import { ROWS, TOOLS } from '../public/assets/tools.js';
import { matchesRow, emptyFilters } from '../public/assets/launch-filters.js';
import { needsPaidService, NEEDS_PAID_LABEL, freeTag } from '../public/assets/facts.js';

const SITE = 'https://www.openorbia.com';
export const searchHref = q => `/tools/?q=${encodeURIComponent(q).replace(/%20/g, '+')}`;

// key = the heading in CATEGORY_LINKS. audiences = where a topic's tools come from (a topic can narrow it in `topics`);
// more = an audience whose remaining tools are listed at the end, so every Job seekers or Security teams tool is on a category page.
export const MAIN_CATEGORIES = [
  {
    slug: 'productivity', blurb: 'Private AI chat, answers from your documents, meeting notes, email, web search, social media, images and transcription.', key: 'Productivity', audiences: ['biz'], more: 'biz', moreLabel: 'More productivity tools',
    title: 'Free AI productivity tools: chat, docs, meetings | OpenOrbia',
    h1: 'Free AI tools for <em>productivity</em>.',
    description: 'Free AI tools for private chat, your documents, meetings, email, AI search and social media: open source, or a real free plan, no trial or card to sign up.',
    intro: 'AI assistants you can run privately, tools that answer questions from your own documents, and open-source apps for meetings, email, web search and social media.',
  },
  {
    slug: 'automation-and-ai', blurb: 'Workflow automation, AI agents that carry out multi-step work, and chatbot builders.', key: 'Automation & AI', audiences: ['biz', 'sec'], topics: { 'Chatbots & AI apps': ['biz'] },
    title: 'Free AI automation tools: workflows and agents | OpenOrbia',
    h1: 'Free AI tools for <em>automation</em>.',
    description: 'Free AI tools for workflow automation, AI agents and chatbot builders: open source, or a real free plan, no trial or card to sign up.',
    intro: 'Workflow builders that connect your apps, AI agents that carry out multi-step work, and tools for building your own chatbots and AI apps. Some of the agents here are built for security teams.',
  },
  {
    slug: 'careers', blurb: 'Resumes and CVs, cover letters, job tracking, interview practice and LinkedIn profiles.', key: 'Careers', audiences: ['job'], more: 'job', moreLabel: 'More career tools',
    title: 'Free AI career tools: resumes and interviews | OpenOrbia',
    h1: 'Free AI tools for your <em>career</em>.',
    description: 'Free AI tools for resumes, cover letters, job tracking, interview practice and LinkedIn: open source, or a real free plan, no trial or card to sign up.',
    intro: 'Open-source tools for tailoring a resume, writing cover letters, tracking applications, practicing interviews and improving a LinkedIn profile. Several run on your own computer, so your resume stays with you.',
  },
  {
    slug: 'security', blurb: 'AI red teaming, jailbreak tests, guardrails, pentesting and SOC alert triage.', key: 'Security', audiences: ['sec'], more: 'sec', moreLabel: 'More security tools',
    title: 'Free AI security tools: red teaming and SOC | OpenOrbia',
    h1: 'Free AI tools for <em>security</em>.',
    description: 'Free AI tools for AI red teaming, jailbreak tests, guardrails, pentesting and SOC triage: open source, or a real free plan, no trial or card to sign up.',
    intro: 'Tools for testing AI models and apps for jailbreaks and prompt injection, adding guardrails, running AI-assisted penetration tests on systems you are allowed to test, and triaging alerts in a SOC.',
  },
];

export const CATEGORY_PATHS = MAIN_CATEGORIES.map(c => `/category/${c.slug}/`);

// How the Launch List spreads over the four category pages: some tools are on two (a security scanner that is also an agent), so
// the cards add up to more than the number of tools. -> { categories, listings (the cards' sum), shared (tools on more than one) }
export function categoryStats() {
  const seen = new Map();
  for (const cat of MAIN_CATEGORIES) for (const t of categoryTools(cat)) seen.set(t.slug, (seen.get(t.slug) || 0) + 1);
  const listings = [...seen.values()].reduce((a, n) => a + n, 0);
  return { categories: MAIN_CATEGORIES.length, listings, shared: [...seen.values()].filter(n => n > 1).length };
}
export const categoryBySlug = slug => MAIN_CATEGORIES.find(c => c.slug === slug) || null;
export const categoryHref = cat => `/category/${cat.slug}/`;

const rowsFor = (q, audiences) => ROWS.filter(r => audiences.includes(r[3]) && matchesRow(r, { ...emptyFilters(), free: false, q }));
const toolOf = row => TOOLS.find(t => t.name === row[0]);

// -> [{ label, q, tools }] for each topic that lists at least one tool, then the `more` group. A tool can be under several topics.
export function categoryTopics(cat) {
  const topics = CATEGORY_LINKS[cat.key].map(([label, q]) => ({ label, q, tools: rowsFor(q, cat.topics?.[label] || cat.audiences).map(toolOf) }));
  const listed = new Set(topics.flatMap(t => t.tools.map(x => x.slug)));
  const out = topics.filter(t => t.tools.length);
  if (cat.more) {
    const rest = TOOLS.filter(t => t.category === cat.more && !listed.has(t.slug));
    if (rest.length) out.push({ label: cat.moreLabel, q: '', tools: rest });
  }
  return out;
}

// topics that find no tool in the category's audiences: a content gap to fill with checked tools, never filler (docs/seo/SEO_AUDIT.md)
export const emptyTopics = cat => CATEGORY_LINKS[cat.key].filter(([label, q]) => !rowsFor(q, cat.topics?.[label] || cat.audiences).length).map(([label]) => label);

// every tool on the page once, in order of first appearance
export const categoryTools = cat => [...new Map(categoryTopics(cat).flatMap(t => t.tools).map(t => [t.slug, t])).values()];

// the main categories a tool is listed in (for the "Use cases" row on its page)
export const categoriesForTool = tool => MAIN_CATEGORIES.filter(c => categoryTools(c).some(t => t.slug === tool.slug));

const topicId = label => `t-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;

// JSON-LD: the visible breadcrumb, and the tools on the page as a list of links (no ratings, prices or claims)
export function categoryJsonLd(cat) {
  const url = SITE + categoryHref(cat);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'All tools', item: `${SITE}/tools/` },
        { '@type': 'ListItem', position: 2, name: cat.key, item: url },
      ] },
      { '@type': 'ItemList', name: `Free AI tools for ${cat.key}`, url, numberOfItems: categoryTools(cat).length,
        itemListElement: categoryTools(cat).map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${SITE}/tool/${t.slug}/` })) },
    ],
  };
}

// Each tool gets one full card per page, under the first topic that lists it; a later topic that also lists it names it in one
// line of links instead of repeating the card (2026-12-25: Productivity showed some tools up to four times, ~170 phone screens).
// A topic shows its first CARDS_SHOWN cards and folds the rest behind "Show N more" (still in the page, for search engines).
export const CARDS_SHOWN = 6;
export function topicBlocks(topics) {
  const seen = new Set();
  return topics.map(t => {
    const cards = t.tools.filter(x => !seen.has(x.slug)), also = t.tools.filter(x => seen.has(x.slug));
    cards.forEach(x => seen.add(x.slug));
    return { ...t, cards, also };
  });
}

export function renderCategory(cat) {
  const topics = categoryTopics(cat), tools = categoryTools(cat);
  const paid = tools.filter(t => needsPaidService(t.facts)).length;
  const optional = tools.filter(t => t.facts.paidDeps?.level === 'optional').length;
  const others = MAIN_CATEGORIES.filter(c => c !== cat);
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/tools/">Tools</a><span aria-hidden="true">/</span><span>${esc(cat.key)}</span></nav>
<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${tools.length} tools · ${topics.length} topics</span>
  <h1>${cat.h1}</h1>
  <p>${esc(cat.intro)}</p>
  <p class="cat-how">Every tool shows what is free, whether a card or a paid API key is needed, and where your data goes, checked against its official docs. ${paid ? `${paid} ${paid === 1 ? 'tool needs' : 'tools need'} a paid service and ${paid === 1 ? 'is' : 'are'} labeled.` : 'None of them needs a paid service to work.'}${optional ? ` ${optional} can also use a paid AI service if you choose; the tool page says which.` : ''}</p>
</section>
<nav class="cat-jump" aria-label="${esc(cat.key)} topics"><ul>${topics.map(t => `<li><a href="#${topicId(t.label)}">${esc(t.label)}</a></li>`).join('')}</ul></nav>
${cat.slug === 'security' ? SEC_NOTICE : ''}
${topicBlocks(topics).map(t => `<section class="alts cat-topic" id="${topicId(t.label)}" aria-labelledby="${topicId(t.label)}-h">
  <h2 id="${topicId(t.label)}-h">${esc(t.label)}</h2>
  ${t.cards.length ? `<ul class="tp-grid">${t.cards.slice(0, CARDS_SHOWN).map(tool => toolCard(tool)).join('')}</ul>` : ''}
  ${t.cards.length > CARDS_SHOWN ? `<details class="cat-all"><summary>Show ${t.cards.length - CARDS_SHOWN} more</summary><ul class="tp-grid">${t.cards.slice(CARDS_SHOWN).map(tool => toolCard(tool)).join('')}</ul></details>` : ''}
  ${t.also.length ? `<p class="cat-also">${t.cards.length ? 'Also fits this topic' : 'Listed above, and also fit this topic'}: ${t.also.map(tool => `<a href="/tool/${esc(tool.slug)}/">${esc(tool.name)}</a>`).join(', ')}</p>` : ''}
  ${t.q ? `<p class="tool-note"><a href="${esc(searchHref(t.q))}">Filter “${esc(t.label)}” in All tools</a></p>` : ''}
</section>`).join('\n')}
<section class="about cat-more" aria-labelledby="cat-more-h">
  <h2 id="cat-more-h">More ways to browse</h2>
  <p>${others.map(c => `<a href="${categoryHref(c)}">${esc(c.key)}</a>`).join(' · ')} · <a href="/tools/">All tools</a></p>
  <p>By who you are: <a href="/tools/?for=biz">Small businesses</a> · <a href="/tools/?for=job">Job seekers</a> · <a href="/tools/?for=sec">Security teams</a>. By setup: <a href="/collection/self-hosted/">Self-hosted</a> · <a href="/tools/?setup=browser">No install</a> · <a href="/tools/?local=1">Works with local AI</a> · <a href="/tools/?os=1">Open source only</a>.</p>
  <p>Writing about free AI tools? <a href="/embed/">Add a free-tools list to your blog</a>, or link to this page: it stays up to date as tools are rechecked.</p>
  <p class="tool-note">How tools are grouped: a tool is listed under a topic when the search in All tools finds it for that topic, so a tool can be under more than one topic or category. Something misplaced? <a href="/contact/">Tell us</a>. <a href="/how-we-check/">How we check tools</a>.</p>
</section>`;
  return layout({ title: cat.title, description: cat.description, path: categoryHref(cat), body, jsonLd: categoryJsonLd(cat) });
}

// The homepage's "Explore AI tools by category" cards (scripts/build-home.mjs writes them into public/index.html): each card links to
// its category page, then lists its topics as the same Launch List searches the footer uses.
export const homeCategoriesHtml = () => `<div class="cat-row cat-row-4">
      ${MAIN_CATEGORIES.map(c => `<div class="cat cat-main"><a class="cat-link" href="${categoryHref(c)}"><span class="k">${categoryTools(c).length} tools</span><h3>${esc(c.key)}</h3><p>${esc(c.blurb)}</p></a>
        <ul class="cat-subs" aria-label="${esc(c.key)} topics">${categoryTopics(c).filter(t => t.q).map(t => `<li><a href="${esc(searchHref(t.q))}">${esc(t.label)}</a></li>`).join('')}</ul></div>`).join('\n      ')}
    </div>`;

const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' };

export function categoryResponse({ params }) {
  const cat = categoryBySlug(String(params?.slug ?? '').replace(/\/+$/, ''));
  if (cat) return new Response(renderCategory(cat), { status: 200, headers: HEADERS });
  const body = layout({ title: 'Category not found | OpenOrbia', description: 'This category is not on OpenOrbia.', path: '/tools/', noindex: true,
    body: '<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That category <em>is not here</em>.</h1>\n<p>Browse <a href="/tools/">all tools</a>.</p></section>' });
  return new Response(body, { status: 404, headers: { ...HEADERS, 'cache-control': 'no-store' } });
}
