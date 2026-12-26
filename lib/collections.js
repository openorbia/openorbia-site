// /collection/<slug>/: cross-cutting lists of Launch List tools, built only from facts already on each tool (no new claims).
// The first one, /collection/self-hosted/, answers the searches Search Console shows most often ("self hosted ai platform",
// "self hosted ai"; docs/seo/SEO_AUDIT_2026-11-20.md). A tool is listed when its checked setup is "Install & self-host", or it is a
// desktop app that works with local AI (it runs on your own machine). Grouped by the four main categories, in their order.

import { esc } from './html.js';
import { layout } from './layout.js';
import { MAIN_CATEGORIES, categoryTools, categoryHref, CARDS_SHOWN } from './categories.js';
import { toolCard } from './tool-card.js';
import { TOOLS, ALSO_FOR } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { bestBySlug, bestHref } from './best.js';

const SITE = 'https://www.openorbia.com';

export const isSelfHosted = t => t.facts.setup === 'Install & self-host' || (t.facts.setup === 'Desktop app' && !!t.localAI);

export const COLLECTIONS = [
  {
    slug: 'self-hosted',
    name: 'Self-hosted',
    match: isSelfHosted,
    title: 'Self-hosted AI: free platforms and tools | OpenOrbia',
    description: 'Free self-hosted AI platforms for chat, agents and workflows, run on your own server or computer. See what needs a card or paid key.',
    h1: 'Free <em>self-hosted</em> AI platforms and tools',
    intro: 'AI platforms you run yourself, on your own server, in Docker or as a desktop app, so your data stays with you. Every one is free (open source, or a real free plan with no trial and no card to sign up), and each tool page says what is free, whether a card or a paid API key is needed, and where your data goes.',
  },
];

// Added 2026-12-01 (website review, item 7): the Launch List's setup and audience filters as real pages, with their own titles and
// intros, in the sitemap. Same rule as above: each one is only a filter over facts the tools already have (setup, local AI,
// category, ALSO_FOR), so a page never says anything its tools' pages don't.
const FREE_LINE = 'Every one is free: open source, or a real free plan with no trial and no card to sign up. Each tool page shows what is free, whether a card or a paid service is needed, and where your data goes.';
COLLECTIONS.push(
  { slug: 'no-install', name: 'No install', match: t => t.facts.setup === 'Browser, ready to use',
    title: 'Free AI tools that need no install | OpenOrbia',
    description: 'Free AI tools you use in your browser, with nothing to download or set up. Each one checked against its official docs, so you know what is free.',
    h1: 'Free AI tools with <em>no install</em>', intro: `Tools you open in your browser and use right away. ${FREE_LINE}` },
  { slug: 'desktop-apps', name: 'Desktop apps', match: t => t.facts.setup === 'Desktop app',
    title: 'Free AI desktop apps for your computer | OpenOrbia',
    description: 'Free AI desktop apps you download and run on your own computer: chat, images, transcription, browsing and more. Each one checked.',
    h1: 'Free AI <em>desktop apps</em>', intro: `Apps you download and run on your own computer. ${FREE_LINE}` },
  { slug: 'local-ai', name: 'Works with local AI', match: t => !!t.localAI,
    title: 'Free AI tools that work with local AI models | OpenOrbia',
    description: 'Free AI tools that can run with local models, such as Ollama, on your own computer, so your data can stay with you. Each one checked.',
    h1: 'Free AI tools that work with <em>local AI</em>', intro: `Tools that can use an AI model running on your own computer, such as one in Ollama, instead of a cloud service. ${FREE_LINE}` },
  { slug: 'small-businesses', name: 'Small businesses', match: t => t.category === 'biz',
    title: 'Free AI tools for small businesses | OpenOrbia',
    description: 'Free AI tools for small businesses: private chat, documents, meetings, email, automation, chatbots and social media. Each one checked.',
    h1: 'Free AI tools for <em>small businesses</em>', intro: `AI tools a small team can run without a budget, for documents, meetings, email, automation and social media. ${FREE_LINE}` },
  { slug: 'job-seekers', name: 'Job seekers', match: t => t.category === 'job',
    title: 'Free AI tools for job seekers | OpenOrbia',
    description: 'Free AI tools for job seekers: resumes, cover letters, job tracking, interview practice and LinkedIn. Each one checked against its docs.',
    h1: 'Free AI tools for <em>job seekers</em>', intro: `Tools for tailoring a resume, writing cover letters, tracking applications and practicing interviews. ${FREE_LINE}` },
  { slug: 'security-teams', name: 'Security teams', match: t => t.category === 'sec',
    title: 'Free AI tools for security teams | OpenOrbia',
    description: 'Free AI tools for security teams: AI red teaming, jailbreak tests, guardrails, pentesting and SOC triage. Each one checked against its official docs.',
    h1: 'Free AI tools for <em>security teams</em>', intro: `Tools for testing AI apps for jailbreaks and prompt injection, adding guardrails, pentesting systems you are allowed to test, and triaging alerts. ${FREE_LINE}` },
  { slug: 'developers', name: 'Developers', match: t => ALSO_FOR.dev.includes(t.name),
    title: 'Free AI tools for developers | OpenOrbia',
    description: 'Free AI tools for developers: run open models, build agents and chatbots, automate workflows and test AI apps. Each one checked.',
    h1: 'Free AI tools for <em>developers</em>', intro: `Tools for building, running and testing AI apps: local models, agent and chatbot builders, workflow automation and LLM testing. ${FREE_LINE}` },
  { slug: 'researchers-and-writers', name: 'Researchers & writers', match: t => ALSO_FOR.research.includes(t.name),
    title: 'Free AI tools for researchers and writers | OpenOrbia',
    description: 'Free AI tools for researchers and writers: ask questions across your documents and sources, and search the web with citations.',
    h1: 'Free AI tools for <em>researchers &amp; writers</em>', intro: `Tools for reading, searching and working across your sources, documents and interviews. ${FREE_LINE}` },
  { slug: 'creators-and-marketers', name: 'Creators & marketers', match: t => ALSO_FOR.creators.includes(t.name),
    title: 'Free AI tools for creators and marketers | OpenOrbia',
    description: 'Free AI tools for creators and marketers: images, transcription, social posts and scheduling. Each one checked against its docs.',
    h1: 'Free AI tools for <em>creators &amp; marketers</em>', intro: `Tools for making images, transcribing audio and writing and scheduling social posts. ${FREE_LINE}` },
  // added 2026-12-26: the most-asked question about "free" AI tools is whether they quietly need a paid API key or subscription
  { slug: 'no-paid-api', name: 'No paid API needed', match: t => !needsPaidService(t.facts),
    title: 'Free AI tools that need no paid API key | OpenOrbia',
    description: 'Free AI tools that work without a paid API key, subscription or paid cloud service. Each one checked against its official docs.',
    h1: 'Free AI tools that need <em>no paid API</em>', intro: `Many "free" AI tools only work once you add a paid API key. These don't: each one runs without a paid API key, subscription or paid cloud service, checked against its official docs. A paid option may exist, and each tool page says so. ${FREE_LINE}` },
);

export const COLLECTION_PATHS = COLLECTIONS.map(c => `/collection/${c.slug}/`);
export const collectionBySlug = slug => COLLECTIONS.find(c => c.slug === slug) || null;
export const collectionHref = c => `/collection/${c.slug}/`;

// -> [{ label, href, tools }]: each tool once, under the first main category that lists it; tools no category lists go last
export function collectionGroups(col) {
  const seen = new Set(), groups = [];
  for (const cat of MAIN_CATEGORIES) {
    const tools = categoryTools(cat).filter(t => col.match(t) && !seen.has(t.slug));
    tools.forEach(t => seen.add(t.slug));
    if (tools.length) groups.push({ label: cat.key, href: categoryHref(cat), tools });
  }
  const rest = TOOLS.filter(t => col.match(t) && !seen.has(t.slug));
  if (rest.length) groups.push({ label: 'More', href: '/tools/', tools: rest });
  return groups;
}

export const collectionTools = col => collectionGroups(col).flatMap(g => g.tools);

const groupId = label => `g-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;

export function collectionJsonLd(col) {
  const url = SITE + collectionHref(col), tools = collectionTools(col);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'All tools', item: `${SITE}/tools/` },
        { '@type': 'ListItem', position: 2, name: col.name, item: url },
      ] },
      { '@type': 'ItemList', name: `Free ${col.name.toLowerCase()} AI tools`, url, numberOfItems: tools.length,
        itemListElement: tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${SITE}/tool/${t.slug}/` })) },
    ],
  };
}

export function renderCollection(col) {
  const groups = collectionGroups(col), tools = groups.flatMap(g => g.tools);
  const paid = tools.filter(t => needsPaidService(t.facts)).length;
  const desktop = tools.filter(t => t.facts.setup === 'Desktop app').length;
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/tools/">Tools</a><span aria-hidden="true">/</span><span>${esc(col.name)}</span></nav>
<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${tools.length} tools · ${groups.length} ${groups.length === 1 ? "category" : "categories"}</span>
  <h1>${col.h1}</h1>
  <p>${esc(col.intro)}</p>
  <p class="cat-how">${col.slug === 'self-hosted' ? `${tools.length - desktop} install on your own server (most with Docker) and ${desktop} ${desktop === 1 ? 'is a desktop app' : 'are desktop apps'} that ${desktop === 1 ? 'works' : 'work'} with local AI. ` : ''}${paid ? `${paid} ${paid === 1 ? 'tool needs' : 'tools need'} a paid AI service and ${paid === 1 ? 'is' : 'are'} labeled.` : 'None of them needs a paid service to work.'}</p>
${col.slug === 'self-hosted' ? selfHostedBestLink() : ''}</section>
<nav class="cat-jump" aria-label="${esc(col.name)} by category"><ul>${groups.map(g => `<li><a href="#${groupId(g.label)}">${esc(g.label)}</a></li>`).join('')}</ul></nav>
${groups.map(g => `<section class="alts cat-topic" id="${groupId(g.label)}" aria-labelledby="${groupId(g.label)}-h">
  <h2 id="${groupId(g.label)}-h">${esc(g.label)}</h2>
  <ul class="tp-grid">${g.tools.slice(0, CARDS_SHOWN).map(tool => toolCard(tool)).join('')}</ul>
  ${g.tools.length > CARDS_SHOWN ? `<details class="cat-all"><summary>Show ${g.tools.length - CARDS_SHOWN} more</summary><ul class="tp-grid">${g.tools.slice(CARDS_SHOWN).map(tool => toolCard(tool)).join('')}</ul></details>` : ''}
  <p class="tool-note"><a href="${esc(g.href)}">All ${esc(g.label)} tools</a></p>
</section>`).join('\n')}
${col.slug === 'self-hosted' ? SELF_HOSTED_FAQ : ''}<section class="about cat-more" aria-labelledby="col-more-h">
  <h2 id="col-more-h">More ways to browse</h2>
  <p class="tool-note">${COLLECTIONS.filter(c => c.slug !== col.slug).map(c => `<a href="${collectionHref(c)}">${esc(c.name)}</a>`).join(' · ')}</p>
  <p class="tool-note">Browse by category: ${MAIN_CATEGORIES.map(c => `<a href="${categoryHref(c)}">${esc(c.key)}</a>`).join(' · ')} · <a href="/tools/">All tools</a>. <a href="/how-we-check/">How we check tools</a>.</p>
</section>`;
  return layout({ title: col.title, description: col.description, path: collectionHref(col), body, jsonLd: collectionJsonLd(col) });
}

// A short pointer from the self-hosted page to the side-by-side list built from the same checked facts
function selfHostedBestLink() {
  const best = bestBySlug('free-self-hosted-ai-platforms');
  return best ? `  <p class="cat-how">Want a side-by-side table of the platforms? See <a href="${bestHref(best)}">${esc(best.title)}</a>.</p>\n` : '';
}

// The self-hosted page's own questions (only that page: the answers are about running software yourself)
const SELF_HOSTED_FAQ = `<section class="about cat-more" aria-labelledby="col-faq-h">
  <h2 id="col-faq-h">Self-hosted AI, briefly</h2>
  <h3>What is a self-hosted AI platform?</h3>
  <p>Software for AI chat, agents or workflows that you run on your own server or computer instead of on a company’s cloud. Where your data goes also depends on what you connect it to: a local model keeps prompts on your machine, while an outside AI service receives what you send it.</p>
  <h3>Is self-hosted AI free?</h3>
  <p>The software on this page is free: open source, or a real free plan with no trial and no card to sign up. Any paid service a tool needs is shown up front. Running it costs whatever your own computer or server costs, and some tools can also call a paid AI service if you choose to; those are labeled, and each tool page says which.</p>
  <h3>Do I need a powerful computer?</h3>
  <p>For the platforms themselves, usually not. Running AI models locally (for example with Ollama) needs more memory, and a graphics card helps. Each tool page lists what it needs to get started.</p>
</section>
`;

const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' };

export function collectionResponse({ params }) {
  const col = collectionBySlug(String(params?.slug ?? '').replace(/\/+$/, ''));
  if (col) return new Response(renderCollection(col), { status: 200, headers: HEADERS });
  const body = layout({ title: 'Collection not found | OpenOrbia', description: 'This collection is not on OpenOrbia.', path: '/tools/', noindex: true,
    body: '<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That collection <em>is not here</em>.</h1>\n<p>Browse <a href="/tools/">all tools</a>.</p></section>' });
  return new Response(body, { status: 404, headers: { ...HEADERS, 'cache-control': 'no-store' } });
}
