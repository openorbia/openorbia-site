// /guides/: one page for everything that helps people choose a free AI tool (added 2026-12-02, phase 3 of the site organization:
// Discover / Launch / Trust). The guides themselves stay where they are; this page gives them one home, and the Tools menu and the
// footer's Guides column link here. hubCards() is the card grid this page, About's Trust section and /developers/ share.

import { esc } from './html.js';
import { layout } from './layout.js';
import { ALTERNATIVES, alternativeHref } from './alternatives.js';
import { COMPARISONS, compareHref } from './compare.js';
import { BEST, bestHref } from './best.js';
import { FREE_TO_TRY_PATHS } from './free-to-try.js';

const SITE = 'https://www.openorbia.com';
export const GUIDES_PATH = '/guides/';

// items: [{ href, title, text }] -> a grid of link cards (styles: .hub-grid in public/assets/launch.css)
export const hubCards = (items, label) => `<ul class="hub-grid"${label ? ` aria-label="${esc(label)}"` : ''}>${items.map(i =>
  `<li><a class="hub-card" href="${esc(i.href)}"><b>${esc(i.title)}</b><span>${esc(i.text)}</span></a></li>`).join('')}</ul>`;

// the guides, in the order people need them: pick, check it fits, compare, then ask
export const GUIDES = [
  { href: '/finder/', title: 'AI Finder', text: 'Say what you want to do and get a free step-by-step workflow, one checked tool per step.' },
  { href: '/stack/', title: 'Build my free AI stack', text: 'Four questions, one checked free tool for each job you do.' },
  { href: '/compare/', title: 'Compare tools', text: 'Two or three tools side by side: what is free, the card, the catch.' },
  { href: '/free-ai-apis/', title: 'Free AI APIs', text: 'What each AI API gives for free, and when you start paying.' },
  { href: '/will-it-run/', title: 'Will it run on my PC?', text: 'How much memory a local AI model needs, before you download it.' },
  { href: '/request/', title: 'Find my free setup', text: 'Tell us the task. We reply with a free setup from tools we have checked.' },
  ...(FREE_TO_TRY_PATHS.length ? [{ href: '/free-to-try/', title: 'Free to try', text: 'Tools whose free part runs out, with the limits stated.' }] : []),
  { href: '/wanted/', title: 'Free alternative wanted', text: 'Paid tools people want a free alternative to, and what we found.' },
];

export function guidesJsonLd() {
  const url = `${SITE}${GUIDES_PATH}`;
  const all = [...GUIDES.map(g => [g.title, g.href]), ...BEST.map(p => [p.h1.replace(/<[^>]+>/g, ''), bestHref(p)]), ...ALTERNATIVES.map(a => [`Free alternatives to ${a.paid}`, alternativeHref(a)])];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'CollectionPage', '@id': `${url}#page`, url, name: 'Guides', isPartOf: { '@id': `${SITE}/#website` } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'OpenOrbia', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Guides', item: url },
      ] },
      { '@type': 'ItemList', name: 'OpenOrbia guides', numberOfItems: all.length,
        itemListElement: all.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, url: `${SITE}${href}` })) },
    ],
  };
}

export function renderGuides() {
  const alts = ALTERNATIVES.map(a => ({ href: alternativeHref(a), title: `Free alternatives to ${a.paid}`, text: `${a.tools.length} free tools for ${a.job}.` }));
  const best = BEST.map(p => ({ href: bestHref(p), title: p.h1.replace(/<[^>]+>/g, ''), text: `${p.tools.length} free tools, side by side, with the catch.` }));
  const comps = COMPARISONS.slice(0, 6).map(c => ({ href: compareHref(c), title: c.name, text: `For ${c.job}, side by side.` }));
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Guides</span>
  <h1>Choose the right <em>free tool</em></h1>
  <p>Short guides that answer the questions people ask before they install or sign up. Every fact comes from the tools' official docs.</p>
</section>
<section class="about" aria-labelledby="g-h">
  <h2 id="g-h">Start here</h2>
  ${hubCards(GUIDES, 'Guides')}
</section>
<section class="about" aria-labelledby="best-h">
  <h2 id="best-h">Free tools by job</h2>
  ${hubCards(best, 'Free tools by job')}
</section>
<section class="about" aria-labelledby="alt-h">
  <h2 id="alt-h">Free alternatives to paid tools</h2>
  ${hubCards(alts, 'Free alternatives')}
</section>
<section class="about" aria-labelledby="cmp-h">
  <h2 id="cmp-h">Popular comparisons</h2>
  ${hubCards(comps, 'Comparisons')}
  <p><a href="/compare/">All comparisons →</a></p>
</section>
<p class="back"><a href="/tools/">← Browse all tools</a> · <a href="/developers/">For developers</a></p>`;
  return layout({
    title: 'Guides: choose the right free AI tool | OpenOrbia',
    description: 'Compare free AI tools, check what free AI APIs give, see if a local model runs on your PC, and find free alternatives to paid tools.',
    path: GUIDES_PATH,
    body,
    jsonLd: guidesJsonLd(),
  });
}

export const guidesResponse = () => new Response(renderGuides(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
