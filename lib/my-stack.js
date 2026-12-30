// /my-stack/?n=<name>&t=<slug,slug,...>: a shared "My free AI stack" (founder's request, 2026-12-30). A visitor shares one of their
// My Workspace lists, or their saved tools, as a link. The whole stack is in the link itself: nothing is stored on OpenOrbia, which
// keeps My Workspace's promise that the visitor's data never leaves their device unless they share it.
//
// Only listed tools are shown (unknown slugs are dropped), with the same checked facts as their tool pages. The name was typed by a
// visitor, so it is cleaned, escaped, and the page says OpenOrbia didn't write it. Shared stacks are noindex (anyone can make one),
// and the canonical address is the stack picker (/stack/), so they never compete with the site's own pages in search.
import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { toolBySlug } from '../public/assets/tools.js';

const SITE = 'https://www.openorbia.com';
export const STACK_MAX = { tools: 24, name: 40 };
const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

// -> { name, tools } from the query; name '' when none was given
export function readStack(params) {
  const name = String(params.get('n') ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, STACK_MAX.name);
  const slugs = [...new Set(String(params.get('t') ?? '').split(',').map(s => s.trim()).filter(s => SLUG.test(s)))];
  const tools = slugs.map(toolBySlug).filter(Boolean).slice(0, STACK_MAX.tools);
  return { name, tools };
}

// the share link for a name and a list of slugs (the same rules the page reads with)
export const stackUrl = (name, slugs) => `${SITE}/my-stack/?${new URLSearchParams({ ...(name ? { n: String(name).slice(0, STACK_MAX.name) } : {}), t: slugs.slice(0, STACK_MAX.tools).join(',') })}`;

const facts = t => [t.facts.freeTier, t.facts.cardRequired === 'no' && !/no card/i.test(t.facts.freeTier) ? 'No card' : '', t.facts.setup].filter(Boolean).join(' · ');

export function renderMyStack({ name, tools }) {
  const title = name ? `${name}: a free AI stack` : 'A free AI stack';
  const noCard = tools.filter(t => t.facts.cardRequired === 'no').length;
  const body = `<section class="lboard-hero ms-hero"><span class="badge"><i></i>Shared from My Workspace</span>
<h1>${name ? `${esc(name)}` : 'A free AI <em>stack</em>'}</h1>
<p>${tools.length} free AI tool${tools.length === 1 ? '' : 's'}${tools.length ? `, ${noCard === tools.length ? 'none needs a card' : `${noCard} with no card needed`}` : ''}. Each fact below is checked against the tool's official docs, like every OpenOrbia listing.</p>
${tools.length ? `<ul class="ws-list ms-list">${tools.map(t => `<li class="ws-row"><a class="ws-tool" href="/tool/${esc(t.slug)}/"><b>${esc(t.name)}</b><span>${esc(t.description)}</span><small>${esc(facts(t))}</small></a></li>`).join('')}</ul>` : '<p class="ws-empty">This link has no tools that are still on OpenOrbia.</p>'}
<p class="ms-acts"><button class="btn pri" type="button" id="ms-save" data-slugs="${esc(tools.map(t => t.slug).join(','))}" data-name="${esc(name)}" hidden>☆ Save to my workspace</button> <a class="btn ghost" href="/stack/">Build your own stack</a> ${tools.length >= 2 && tools.length <= 4 ? `<a class="btn ghost" href="/compare/?tools=${esc(tools.map(t => t.slug).join(','))}">Compare them</a>` : ''}</p>
<p class="ws-msg" id="ms-msg" role="status" aria-live="polite"></p>
<p class="ms-note">${name ? 'The name was written by the person who shared this link, not by OpenOrbia. ' : ''}Nothing about this stack is stored on OpenOrbia: it is all in the link.</p>
</section>
<script type="module" src="${asset('my-stack.js')}"></script>`;
  return layout({
    title: `${title} | OpenOrbia`,
    description: tools.length ? `${tools.slice(0, 5).map(t => t.name).join(', ')}${tools.length > 5 ? ` and ${tools.length - 5} more` : ''}: free AI tools, with the catch spelled out.` : 'A free AI stack shared from OpenOrbia.',
    path: '/my-stack/', canonical: '/stack/', noindex: true, body,
  });
}

export function myStackResponse({ request }) {
  const stack = readStack(new URL(request.url).searchParams);
  return new Response(renderMyStack(stack), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600', 'x-robots-tag': 'noindex' } });
}
