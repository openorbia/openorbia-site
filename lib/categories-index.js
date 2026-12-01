// /categories/: every way to browse the free AI tools on one page, in the same order as the header's Tools menu: the four category
// pages with their topics, then the audiences, then the setups and collections. Counts come from the Launch List, so they never go
// stale; the links are the same ones the header and footer use (lib/nav-links.js).

import { esc } from './html.js';
import { layout } from './layout.js';
import { MAIN_CATEGORIES, categoryHref, categoryTools, categoryTopics, searchHref } from './categories.js';
import { SETUP_LINKS, MORE_TOOL_LINKS } from './nav-links.js';
import { ROWS, FOR_OPTIONS } from '../public/assets/tools.js';
import { matchesRow, parseFilters } from '../public/assets/launch-filters.js';

const SITE = 'https://openorbia.com';
const toolsFor = key => ROWS.filter(r => matchesRow(r, parseFilters(`?for=${key}`))).length;
const plural = n => `${n} tool${n === 1 ? '' : 's'}`;

export function categoriesJsonLd() {
  const url = `${SITE}/categories/`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'CollectionPage', '@id': `${url}#page`, url, name: 'Categories', isPartOf: { '@id': `${SITE}/#website` } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'OpenOrbia', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Categories', item: url },
      ] },
      { '@type': 'ItemList', name: 'Free AI tool categories', numberOfItems: MAIN_CATEGORIES.length,
        itemListElement: MAIN_CATEGORIES.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.key, url: `${SITE}${categoryHref(c)}` })) },
    ],
  };
}

export function renderCategories() {
  const cats = MAIN_CATEGORIES.map(c => `<li><a href="${categoryHref(c)}"><b>${esc(c.key)}</b></a> · ${plural(categoryTools(c).length)}. ${esc(c.blurb)}
      <br><span class="tool-note">${categoryTopics(c).filter(t => t.q).map(t => `<a href="${esc(searchHref(t.q))}">${esc(t.label)}</a>`).join(' · ')}</span></li>`).join('\n      ');
  const audiences = Object.entries(FOR_OPTIONS).map(([key, label]) => `<li><a href="/launch-list/?for=${key}"><b>${esc(label)}</b></a> · ${plural(toolsFor(key))} that run free</li>`).join('\n      ');
  const setups = [
    ...SETUP_LINKS.map(([href, label]) => `<li><a href="${href}"><b>${label}</b></a></li>`),
    ...MORE_TOOL_LINKS.filter(([href]) => href !== '/categories/').map(([href, label]) => `<li><a href="${href}"><b>${label}</b></a></li>`),
  ].join('\n      ');
  const body = `<div class="hwc">
  <section aria-labelledby="cats-h">
    <span class="badge"><i></i>Browse</span>
    <h1 id="cats-h">Free AI tools by <em>category</em>.</h1>
    <p class="hwc-sub">Every way to browse OpenOrbia's free AI tools: by the kind of work, by who you are, and by how you want to run them. Each tool is open source or has a real free plan, with no trial and no card to sign up. Any paid service a tool needs is shown up front.</p>
    <p class="cat-note">Some tools fit more than one category, so the counts on this page add up to more than the number of tools.</p>
  </section>

  <section class="hwc-sec" aria-labelledby="kind-h">
    <h2 id="kind-h">By kind of work</h2>
    <ul class="mk-list">
      ${cats}
    </ul>
  </section>

  <section class="hwc-sec" aria-labelledby="aud-h">
    <h2 id="aud-h">By who you are</h2>
    <ul class="mk-list">
      ${audiences}
    </ul>
  </section>

  <section class="hwc-sec" aria-labelledby="setup-h">
    <h2 id="setup-h">By setup</h2>
    <ul class="mk-list">
      ${setups}
    </ul>
  </section>

  <p class="back"><a href="/launch-list/">All tools →</a> · <a href="/how-we-check/">How we check tools</a></p>
</div>`;
  return layout({
    title: 'Categories: browse free AI tools by kind, audience and setup | OpenOrbia',
    description: 'Browse free AI tools for productivity, automation, careers and security, for job seekers, small businesses, security teams and more, or by setup: no install, desktop or self-hosted.',
    path: '/categories/',
    body,
    jsonLd: categoriesJsonLd(),
  });
}

export const categoriesResponse = () => new Response(renderCategories(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
