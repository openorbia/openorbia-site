import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asset } from '../lib/asset-versions.js';
import { readFileSync, existsSync } from 'node:fs';
import { headerHtml, HEADER_CSS, MENUS } from '../lib/header.js';
import { layout, MARK } from '../lib/layout.js';
import { renderMakers } from '../lib/makers.js';
import { renderTool } from '../lib/tool-pages.js';
import { renderHowWeCheck } from '../lib/how-we-check.js';
import { renderHowVotingWorks } from '../lib/how-voting-works.js';
import { renderSubmit, renderRequest } from '../lib/form-pages.js';
import { toolBySlug, ROWS } from '../public/assets/tools.js';
import { parseFilters, matchesRow } from '../public/assets/launch-filters.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const STATIC = ['public/index.html', 'public/404.html'];
const headerOf = html => html.slice(html.indexOf('<header class="wrap">'), html.indexOf('</header>') + '</header>'.length);
const HEADER = headerHtml(MARK);

test('the static pages carry exactly the shared header, and the server-rendered pages use it', () => {
  for (const f of STATIC) assert.equal(headerOf(file(f)), HEADER, f);
  const server = {
    layout: layout({ title: 't', description: 'd', path: '/', body: '' }), makers: renderMakers(), howWeCheck: renderHowWeCheck(), howVoting: renderHowVotingWorks(),
    submit: renderSubmit(), request: renderRequest(), tool: renderTool(toolBySlug('meetily')),
  };
  for (const [name, html] of Object.entries(server)) {
    assert.equal(headerOf(html), HEADER, name);
    assert.ok(html.includes(`<script src="${asset('nav.js')}" defer></script>`), `${name}: nav.js`);
  }
  for (const f of STATIC) assert.ok(file(f).includes(`<script src="${asset('nav.js')}" defer></script>`), `${f}: nav.js`);
  assert.ok(existsSync(new URL('../public/assets/nav.js', import.meta.url)));
});

test('the header styles are the same block in launch.css, on the homepage and on the Launch List', () => {
  for (const f of ['public/assets/launch.css', 'public/index.html']) assert.ok(file(f).includes(HEADER_CSS), f);
});

test('without JavaScript nothing is lost: each menu name is a link, the search is a GET form to the Launch List, and Submit a tool stays a button', () => {
  assert.deepEqual([...HEADER.matchAll(/<a class="mm-top" href="([^"]+)">([^<]+)<\/a>/g)].map(m => [m[1], m[2]]), [['/tools/', 'Tools'], ['/launches/', 'Launches'], ['/makers/', 'For makers'], ['/about/', 'About']]);
  assert.ok(HEADER.includes('<form class="nsearch" action="/tools/" method="get" role="search"><input id="nav-q" name="q" type="search"'));
  assert.ok(HEADER.includes('<a class="btn ghost" href="/submit/">Submit a tool</a>'));
  // each arrow says which panel it opens and starts closed
  for (const id of ['tools', 'launches', 'makers', 'about']) assert.ok(HEADER.includes(`aria-expanded="false" aria-controls="mm-${id}"`) && HEADER.includes(`id="mm-${id}"`), id);
  assert.match(HEADER_CSS, /html:not\(\.nav-js\) \.mm:focus-within>\.mm-panel\{display:block\}/, 'keyboard users without the script still open a menu');
});

test('every link in the menus goes to a real page, and every Launch List filter link shows tools', () => {
  const pages = { '/tools/': 'functions/tools/index.js', '/about/': 'functions/about/index.js', '/why-openorbia/': 'functions/why-openorbia/index.js', '/collection/small-businesses/': 'functions/collection/[slug].js', '/collection/job-seekers/': 'functions/collection/[slug].js', '/collection/security-teams/': 'functions/collection/[slug].js', '/collection/developers/': 'functions/collection/[slug].js', '/collection/researchers-and-writers/': 'functions/collection/[slug].js', '/collection/creators-and-marketers/': 'functions/collection/[slug].js', '/collection/no-install/': 'functions/collection/[slug].js', '/collection/desktop-apps/': 'functions/collection/[slug].js', '/collection/local-ai/': 'functions/collection/[slug].js', '/launches/': 'functions/launches/index.js', '/makers/': 'functions/makers/index.js',
    '/submit/': 'functions/submit/index.js', '/request/': 'functions/request/index.js', '/how-we-check/': 'functions/how-we-check/index.js', '/how-voting-works/': 'functions/how-voting-works/index.js',
    '/category/productivity/': 'functions/category/[slug].js', '/category/automation-and-ai/': 'functions/category/[slug].js', '/category/careers/': 'functions/category/[slug].js', '/category/security/': 'functions/category/[slug].js',
    '/collection/self-hosted/': 'functions/collection/[slug].js', '/will-it-run/': 'functions/will-it-run/index.js', '/try/': 'functions/try/index.js', '/compare/': 'functions/compare/index.js', '/free-ai-apis/': 'functions/free-ai-apis/index.js',
    '/hall-of-fame/': 'functions/hall-of-fame/index.js', '/best-of-2026/': 'functions/best-of-2026/index.js', '/2026/': 'functions/2026/index.js', '/free-ai-index/': 'functions/free-ai-index/index.js', '/stats/': 'functions/stats/index.js', '/developers/': 'functions/developers/index.js',
    '/feeds/': 'functions/feeds/index.js', '/verified-free/': 'functions/verified-free/index.js', '/embed/': 'functions/embed/index.js', '/tools/utm-builder/': 'functions/tools/utm-builder/index.js',
    '/wanted/': 'functions/wanted/index.js', '/guides/': 'functions/guides/index.js', '/hub/': 'functions/hub/index.js', '/finder/': 'functions/finder/index.js', '/workspace/': 'functions/workspace/index.js', '/faq/': 'functions/faq/index.js', '/categories/': 'functions/categories/index.js', '/directories/': 'functions/directories/index.js' };
  const hrefs = [...new Set([...Object.values(MENUS).join('').matchAll(/href="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&')))];
  for (const h of hrefs) {
    const url = new URL(h, 'https://www.openorbia.com');
    assert.ok(pages[url.pathname] && existsSync(new URL(`../${pages[url.pathname]}`, import.meta.url)), `${h}: page exists`);
    if (url.pathname === '/tools/') assert.ok(ROWS.filter(r => matchesRow(r, parseFilters(url.search))).length > 0, `${h}: shows tools`);
  }
  assert.ok(hrefs.length >= 12);
});

test('the menus keep the site rules: free launches, no paid placement, and no Advertise link', () => {
  assert.ok(MENUS.makers.includes('Free launches, no paid rankings.'));
  assert.ok(!/advertis|sponsor|promoted/i.test(HEADER));
});

test('the launch sale bar (kept for when SHOW_SALE_BAR is turned back on): about our own paid service, with the code, the plans link, a close button and its end date', async () => {
  const { saleBarHtml, SALE_ENDS, LAUNCH_PROMO } = await import('../lib/promo.js');
  const bar = saleBarHtml();
  assert.ok(bar.includes(`data-ends="${SALE_ENDS}"`) && bar.includes(`data-code="${LAUNCH_PROMO}"`));
  assert.ok(bar.includes('our directory submission service') && bar.includes('href="/directories/"'));
  assert.ok(bar.includes('id="promo-x"') && bar.includes('aria-label="Close the sale bar"'));
  assert.ok(!/advertis|sponsor|promoted|featured|rank|vote/i.test(bar), 'never about a place, rank or vote on OpenOrbia');
  const nav = file('public/assets/nav.js');
  assert.ok(nav.includes("Date.now() < Number(bar.dataset.ends)"), 'hidden after the sale');
  assert.ok(nav.includes('localStorage.setItem(key') && nav.includes('try {'), 'closing it is remembered, and storage errors are caught');
});

test('the launch sale bar runs edge to edge as a tinted band (a Launch sale pill, the code in a dashed box, a plans link), and the header wordmark is larger than the footer one (the orbiting sale badge on the homepage planet is untouched)', () => {
  const rule = start => HEADER_CSS.split(String.fromCharCode(10)).find(r => r.startsWith(start));
  const bar = rule('.promo-bar{');
  assert.ok(bar && bar.includes('margin:0 calc(50% - 50vw) 12px') && bar.includes('linear-gradient(90deg') && bar.includes('border-bottom:1px solid'), 'full width, tinted, one line under it');
  assert.ok(HEADER_CSS.includes('body{overflow-x:clip}'), 'the 100vw band never adds sideways scrolling');
  assert.ok(HEADER_CSS.includes('header.wrap:has(.promo-bar){padding-top:0}'), 'a band, when shown, sits flush with the top of the window');
  assert.ok(/border:1px solid[^}]*border-radius:999px/.test(rule('.promo-tag{')), 'the tag is a pill');
  assert.ok(/border:1\.5px dashed/.test(rule('.promo-code{')), 'the code sits in a dashed box');
  assert.ok(HEADER_CSS.includes('header .brand{font-size:44px;gap:14px}') && HEADER_CSS.includes('header .brand svg{width:66px;height:66px}'));
  const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.ok(home.includes('class="o3-moon') && !/OPENORBIA50/.test(home), 'moons still orbit, but no promo badge');
});

test('no top bar on any page (the founder, 2026-12-01); the announcement and sale bars are kept behind SHOW_TOP_BAR', async () => {
  const { promoBarHtml, announcementBarHtml, SHOW_SALE_BAR, SHOW_TOP_BAR } = await import('../lib/promo.js');
  assert.equal(SHOW_TOP_BAR, false);
  assert.equal(SHOW_SALE_BAR, false);
  assert.equal(promoBarHtml(), '');
  assert.ok(announcementBarHtml().includes('Every listing checked against official documentation.'), 'the announcement is kept for later');
  assert.ok(!/OPENORBIA50|% off|directory submission|promo-code|promo-copy/i.test(announcementBarHtml()), 'no sale, no code');
  assert.ok(!HEADER.includes('promo-bar'));
  for (const f of STATIC) assert.ok(!file(f).includes('id="promo-bar"'), f);
  assert.ok(HEADER_CSS.includes('header.wrap{padding-top:16px}'), 'without a bar the nav keeps a little space above it');
});
