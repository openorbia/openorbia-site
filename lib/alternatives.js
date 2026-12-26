// /alternatives/<paid-tool>/: "Free alternatives to Zapier" and the like. Each page lists the Launch List tools that do the same job,
// built only from the facts already on each tool (public/assets/tools.js, the same values its tool page shows), with the catch and the
// official sources. Nothing is said about the paid tool itself: OpenOrbia has not checked its pricing or features, and the page says so.
//
// A page exists only where the Launch List really has tools for that job: every listed tool shares the page's job (TOPICS), and a
// paid product with nothing honest to list (no writing assistant for Grammarly, no notes app for Notion AI) gets no page. Founder tools
// and tools kept off the homepage are never listed. test/alternatives.test.js checks all of it.

import { esc, categoryName } from './html.js';
import { layout } from './layout.js';
import { TOOLS, toolBySlug, TOPICS } from '../public/assets/tools.js';
import { factRows, formatChecked, isTested } from '../public/assets/facts.js';

const SITE = 'https://www.openorbia.com';
const NOT_CONFIRMED = 'Not confirmed';

// slug, the paid product's name, the job in a few words, the TOPICS key every listed tool must have, the tools (best known first)
export const ALTERNATIVES = [
  { slug: 'zapier', paid: 'Zapier', job: 'automating tasks between your apps', topic: 'automation', slugs: ['n8n', 'activepieces', 'langflow'] },
  { slug: 'chatgpt-plus', paid: 'ChatGPT Plus', job: 'chatting with AI models in an app you control', topic: 'chat', slugs: ['open-webui', 'librechat', 'jan', 'anythingllm'] },
  { slug: 'notebooklm', paid: 'NotebookLM', job: 'chatting with your own documents and turning them into notes', topic: 'documents', slugs: ['open-notebook', 'anythingllm', 'ragflow'] },
  // added 2026-12-25: paid products that are not on the Launch List themselves, each with tools that do the same job
  { slug: 'midjourney', paid: 'Midjourney', job: 'making AI images on your own computer', topic: 'images', slugs: ['comfyui', 'invokeai', 'krita-ai-diffusion'] },
  { slug: 'cursor', paid: 'Cursor', job: 'coding with AI in an editor that works with local or hosted models', topic: 'code', slugs: ['zed', 'twinny'] },
  { slug: 'perplexity', paid: 'Perplexity', job: 'AI search that answers with cited sources', topic: 'search', slugs: ['vane', 'morphic', 'gpt-researcher'] },
  { slug: 'rev', paid: 'Rev', job: 'turning audio and video into text', topic: 'transcription', slugs: ['buzz', 'vibe', 'whisper'] },
  { slug: 'deepl', paid: 'DeepL', job: 'translating text between languages', topic: 'translation', slugs: ['libretranslate', 'argos-translate'] },
  { slug: 'remove-bg', paid: 'remove.bg', job: 'removing image backgrounds', topic: 'images', slugs: ['rembg', 'withoutbg'] },
  { slug: 'lalal-ai', paid: 'LALAL.AI', job: 'splitting songs into vocals and instruments', topic: 'music', slugs: ['ultimate-vocal-remover', 'spleeter'] },
  // added 2026-12-26
  { slug: 'fireflies', paid: 'Fireflies.ai', job: 'recording and transcribing your meetings', topic: 'meetings', slugs: ['meetily', 'quill-meetings'] },
  { slug: 'github-copilot', paid: 'GitHub Copilot', job: 'AI code suggestions inside your editor', topic: 'code', slugs: ['twinny', 'qwen-code', 'zed'] },
  { slug: 'murf', paid: 'Murf AI', job: 'turning text into natural-sounding speech', topic: 'speech', slugs: ['piper', 'f5-tts', 'abogen'] },
  { slug: 'chatbase', paid: 'Chatbase', job: 'building a chatbot that answers from your own documents', topic: 'chatbot-builder', slugs: ['dify', 'maxkb', 'fastgpt'] },
  { slug: 'manus', paid: 'Manus', job: 'AI agents that carry out multi-step tasks for you', topic: 'agents', slugs: ['openmanus', 'agent-zero', 'autogpt'] },
].map(a => ({ ...a, tools: a.slugs.map(s => toolBySlug(s)) }));

export const alternativeBySlug = slug => ALTERNATIVES.find(a => a.slug === slug) || null;
export const alternativeHref = a => `/alternatives/${a.slug}/`;
export const ALTERNATIVE_PATHS = ALTERNATIVES.map(alternativeHref);
export const alternativesListing = tool => ALTERNATIVES.filter(a => a.slugs.includes(tool.slug));

export const altTitle = a => `Free alternatives to ${a.paid}, checked | OpenOrbia`;
export const altDescription = a =>
  `Free alternatives to ${a.paid}: ${a.tools.map(t => t.name).join(', ')}. Free tier, card and the catch, checked against their docs, with sources.`;

// The facts each tool shows here: exactly the values on its tool page (factRows), "Not confirmed" where there is none
export function altRows(tool) {
  const shown = Object.fromEntries(factRows(tool.facts).map(r => [r.key, r.value]));
  return [['Free tier', shown.freeTier], ['Card required', shown.cardRequired], ['Your data', shown.dataLocation], ['Setup', shown.setup], ['The catch', shown.catch]]
    .map(([label, value]) => [label, value || NOT_CONFIRMED]);
}

export function altJsonLd(a) {
  const url = SITE + alternativeHref(a);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'All tools', item: `${SITE}/tools/` },
        { '@type': 'ListItem', position: 2, name: `Free alternatives to ${a.paid}`, item: url },
      ] },
      { '@type': 'ItemList', name: `Free alternatives to ${a.paid}`, url, numberOfItems: a.tools.length,
        itemListElement: a.tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${SITE}/tool/${t.slug}/` })) },
    ],
  };
}

const source = url => { try { const u = new URL(url); return `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`; } catch { return url; } };
const https = t => (t.facts.sources || []).filter(u => String(u).startsWith('https://'));

export function renderAlternative(a) {
  const items = a.tools.map(t => `<li><div class="alt api-row"><span><b><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a></b> <span class="tg cat">${esc(t.license || NOT_CONFIRMED)}</span>
  <span class="alt-d">${esc(t.description)}</span>
  ${altRows(t).map(([label, value]) => `<span class="alt-d"><span class="api-k">${esc(label)}:</span> ${esc(value)}</span>`).join('\n  ')}
  <span class="alt-d"><span class="api-k">Checked:</span> ${esc(formatChecked(t.facts.lastChecked) || NOT_CONFIRMED)}${isTested(t.facts) ? ' · hands-on tested by OpenOrbia' : ''}</span>
  ${https(t).length ? `<span class="alt-d"><span class="api-k">Sources:</span> ${https(t).map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(source(u))}</a>`).join(', ')}</span>` : ''}</span></div></li>`).join('');
  const others = ALTERNATIVES.filter(o => o.slug !== a.slug);
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/tools/">Tools</a><span aria-hidden="true">/</span><span>Free alternatives to ${esc(a.paid)}</span></nav>
<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>${a.tools.length} free tools · ${esc(categoryName(a.tools[0].category))}</span>
  <h1>Free alternatives to <em>${esc(a.paid)}</em></h1>
  <p>Free tools for ${esc(a.job)}. Every fact below is the one on each tool's own page, checked against its official docs, with the catch and the sources. We don't pick a winner: the right one depends on your setup.</p>
  <p class="cat-how">We haven't checked ${esc(a.paid)}'s own pricing or features, so this page says nothing about them. It lists free tools that do the same job.</p>
</section>
<section class="alts cat-topic" aria-labelledby="alts-h">
  <h2 id="alts-h">The free tools</h2>
  <ul class="alt-list">${items}</ul>
</section>
<section class="about cat-more" aria-labelledby="more-h">
  <h2 id="more-h">More free alternatives</h2>
  <ul>${others.map(o => `<li><a href="${alternativeHref(o)}">Free alternatives to ${esc(o.paid)}</a></li>`).join('')}</ul>
  <p class="tool-note">Facts checked against each tool's official docs. A fact the docs do not state says "${NOT_CONFIRMED}". <a href="/how-we-check/">How we check tools</a> · <a href="/tools/">All free AI tools</a></p>
</section>`;
  return layout({ title: altTitle(a), description: altDescription(a), path: alternativeHref(a), body, jsonLd: altJsonLd(a) });
}

const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' };

export function alternativeResponse({ params }) {
  const a = alternativeBySlug(String(params?.slug ?? '').replace(/\/+$/, ''));
  if (a) return new Response(renderAlternative(a), { status: 200, headers: HEADERS });
  const body = layout({ title: 'Page not found | OpenOrbia', description: 'This page is not on OpenOrbia.', path: '/tools/', noindex: true,
    body: '<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That page <em>is not here</em>.</h1>\n<p>Browse <a href="/tools/">all tools</a>.</p></section>' });
  return new Response(body, { status: 404, headers: { ...HEADERS, 'cache-control': 'no-store' } });
}

// Used by the tests: at least two tools, all real, all sharing the page's job, none a founder tool or kept off the homepage
export const alternativeIsValid = a => a.tools.length >= 2 && a.tools.every(Boolean) && a.tools.every(t => TOOLS.includes(t))
  && a.tools.every(t => (TOPICS[t.slug] || []).includes(a.topic))
  && a.tools.every(t => !t.founder && t.facts.featureOnHomepage !== false)
  && /^[a-z0-9-]+$/.test(a.slug) && new Set(a.slugs).size === a.slugs.length;
