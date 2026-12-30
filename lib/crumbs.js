// Breadcrumbs for the inner pages that do not draw their own (layout.js adds them from the page's path). The trail follows the menus:
// a page in a menu group shows "Group / Page", and a group's own page shows "Home / Page". Pages that build their own trail
// (tools, categories, collections, comparisons, free APIs and so on) keep it: layout.js skips any body that already has one.

import { esc } from './html.js';

const GROUPS = [
  { name: 'Launches', root: '/launches/', pages: { '/launches/': 'This week’s launches', '/hall-of-fame/': 'Hall of Fame', '/best-of-2026/': 'Best of 2026', '/2026/': '2026 in review', '/how-voting-works/': 'How voting works' } },
  { name: 'For makers', root: '/makers/', pages: { '/makers/': 'Launch your tool', '/submit/': 'Submit a tool', '/directories/': 'Launch everywhere', '/embed/': 'Embed on your blog' } },
  { name: 'Guides', root: '/guides/', pages: { '/guides/': 'All guides', '/compare/': 'Compare tools', '/will-it-run/': 'Will it run on my PC?', '/request/': 'Find my free setup', '/wanted/': 'Free alternative wanted' } },
  { name: 'About', root: '/about/', pages: {
    '/about/': 'About OpenOrbia', '/why-openorbia/': 'Why OpenOrbia', '/how-we-check/': 'How we check tools', '/verified-free/': 'Verified Free standard', '/free-ai-index/': 'Free AI Index',
    '/stats/': 'Open stats', '/faq/': 'FAQ', '/privacy/': 'Privacy', '/terms/': 'Terms', '/security/': 'Security', '/contact/': 'Contact us' } },
];

// -> [[label, href or null], ...] or null for a page with no trail (the homepage, and pages that are not listed here)
export function crumbTrail(path) {
  for (const g of GROUPS) {
    const label = g.pages[path];
    if (!label) continue;
    return path === g.root ? [['Home', '/'], [label, null]] : [[g.name, g.root], [label, null]];
  }
  return null;
}

export function crumbsHtml(trail) {
  if (!trail) return '';
  const items = trail.map(([label, href]) => (href ? `<a href="${esc(href)}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`));
  return `<nav class="crumbs" aria-label="Breadcrumb">${items.join('<span aria-hidden="true">/</span>')}</nav>\n`;
}
