// The header shared by every page: logo, four dropdown menus (Tools, Launches, For makers, About), a Launch List search and "Submit a tool".
// The server-rendered pages get it from layout.js; the static pages (public/index.html, public/404.html, public/tools/index.html)
// carry a copy, and test/header.test.js fails when a copy drifts. HEADER_CSS is the same block in public/assets/launch.css and in the
// inline styles of the homepage and the Launch List; public/assets/nav.js opens and closes the menus.
//
// Without JavaScript nothing is lost: every menu name is a plain link to its main page, the search is a GET form to /tools/?q=,
// and on a desktop a menu still opens on hover or when the keyboard moves into it.

import { CATEGORY_PAGES, GUIDE_LINKS, LAUNCH_LINKS, MAKER_LINKS, ABOUT_LINKS } from './nav-links.js';

import { promoBarHtml } from './promo.js';

const CHEVRON = '<svg aria-hidden="true" focusable="false" viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON = {
  find: '<path d="M10.5 4a6.5 6.5 0 1 0 4 11.6l4.2 4.2 1.4-1.4-4.2-4.2A6.5 6.5 0 0 0 10.5 4Zm0 2a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z"/>',
  week: '<path d="M12 2c3.3 2 5 5.2 5 9.2 0 1.4-.2 2.8-.7 4.1l2.2 2.2-1.4 1.4-1.8-1.8H8.7l-1.8 1.8-1.4-1.4 2.2-2.2A12.2 12.2 0 0 1 7 11.2C7 7.2 8.7 4 12 2Zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM10 19h4l-2 3-2-3Z"/>',
  maker: '<path d="M12 2 14.6 8.6 21.6 9l-5.4 4.5 1.8 6.8L12 16.6 6 20.3l1.8-6.8L2.4 9l7-.4L12 2Z"/>',
  check: '<path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Zm-1.2 14.2-3.5-3.5 1.4-1.4 2.1 2.1 4.6-4.6 1.4 1.4-6 6Z"/>',
};
const icon = k => `<span class="mm-ic"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20">${ICON[k]}</svg></span>`;
const feature = (href, k, title, text) => `<a class="mm-feat" href="${href}">${icon(k)}<span><b>${title}</b><small>${text}</small></span></a>`;
const col = (heading, links) => `<div class="mm-col"><p class="mm-h">${heading}</p>${links.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}</div>`;
const menu = (id, href, label, panel) => `<div class="mm" data-menu="${id}"><a class="mm-top" href="${href}">${label}</a><button class="mm-btn" type="button" aria-expanded="false" aria-controls="mm-${id}" aria-label="${label} menu">${CHEVRON}</button>
    <div class="mm-panel" id="mm-${id}">${panel}</div></div>`;

// Four short menus (2026-12-02): each opens with one main action, then one or two short columns. The lists are shared with the
// footer (lib/nav-links.js), so the two always match.
// a menu's columns leave out the page its feature card already links to, so no link shows twice in one menu
const without = (href, links) => links.filter(([h]) => h !== href);
export const MENUS = {
  tools: menu('tools', '/tools/', 'Tools',
    feature('/tools/', 'find', 'Search all tools', 'Filter by pricing, category and setup. Every tool checked against its official docs.')
    + `<div class="mm-cols">${col('Categories', CATEGORY_PAGES)}${col('Guides', GUIDE_LINKS)}</div>`),
  launches: menu('launches', '/launches/', 'Launches',
    feature('/launches/', 'week', 'This week’s launches', 'New free tools every Monday. You upvote, the best rise.')
    + `<div class="mm-cols">${col('Launch Week', without('/launches/', LAUNCH_LINKS))}</div>`),
  makers: menu('makers', '/makers/', 'For makers',
    feature('/submit/', 'maker', 'Launch your tool free', 'Free launches, no paid rankings. Ever.')
    + `<div class="mm-cols">${col('Makers', without('/submit/', MAKER_LINKS))}</div>`),
  about: menu('about', '/about/', 'About',
    feature('/how-we-check/', 'check', 'How we check tools', 'Every fact comes from the official docs. No paid rankings.')
    + `<div class="mm-cols">${col('OpenOrbia', [...without('/how-we-check/', ABOUT_LINKS), ['/developers/#mcp-h', 'MCP server and API']])}</div>`),
};

// `mark` is the logo SVG (MARK in layout.js), passed in so this file does not import layout.js
export const headerHtml = mark => `<header class="wrap">${promoBarHtml()}<div class="nav">
  <a class="brand" href="/" aria-label="OpenOrbia home">${mark}<span>Open<span class="grad">Orbia</span></span></a>
  <a class="m-search" href="/tools/" aria-label="Search free AI tools"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20"><path d="M10.5 3a7.5 7.5 0 0 1 5.96 12.06l4.24 4.24-1.4 1.4-4.24-4.24A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z" fill="currentColor"/></svg></a>
  <nav class="links" aria-label="Main">
  ${MENUS.tools}
  ${MENUS.launches}
  ${MENUS.makers}
  ${MENUS.about}
  <form class="nsearch" action="/tools/" method="get" role="search"><input id="nav-q" name="q" type="search" placeholder="Search free tools" aria-label="Search free tools" maxlength="80" autocomplete="off"><kbd>Ctrl K</kbd></form>
  <a class="btn ghost" href="/submit/">Submit a tool</a>
  <a class="nl-pill" id="nl-pill" href="/launches/" aria-label="Next launch: see this week's launches" hidden><span class="nl-pill-k"><i></i>Next launch</span><span class="nl-pill-t" id="nl-pill-t">Every Monday</span></a>
  </nav>
</div></header>`;

export const HEADER_CSS = [
  // the launch sale bar at the top of every page (lib/promo.js); nav.js hides it after the sale or once closed
  // the sale bar runs edge to edge across the top of the window; its text stays centred (body clips the 100vw width so a scrollbar never adds sideways scroll)
  'body{overflow-x:clip}',
  'header.wrap{padding-top:16px}',
  'header.wrap:has(.promo-bar){padding-top:0}',
  '.promo-bar{position:relative;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 16px;margin:0 calc(50% - 50vw) 12px;padding:10px 52px 10px 16px;font-size:15px;color:#e1e6f7;background:linear-gradient(90deg,rgba(91,124,255,.26),rgba(160,123,255,.22) 50%,rgba(255,168,76,.2));border-bottom:1px solid rgba(143,166,255,.32)}',
  '.promo-tag{display:inline-flex;align-items:center;gap:7px;padding:4px 12px;border:1px solid rgba(255,255,255,.28);border-radius:999px;background:rgba(5,7,15,.4);font:600 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:#ffd84d}',
  '.promo-tag i{width:7px;height:7px;border-radius:50%;background:#ffd84d;box-shadow:0 0 8px #ffd84d}',
  '.promo-txt b{color:#ffd84d}',
  '.promo-use{color:var(--muted)}',
  '.promo-code{display:inline-flex;align-items:center;gap:8px;min-height:34px;padding:0 12px;border:1.5px dashed rgba(255,216,77,.75);border-radius:10px;background:rgba(5,7,15,.35);color:var(--ink);font:800 14px var(--mono);letter-spacing:.16em;cursor:pointer}',
  '.promo-code svg{fill:#ffd84d;opacity:.9}',
  '.promo-code:hover{border-style:solid;border-color:#ffd84d}.promo-code:focus-visible{outline:2px solid rgba(255,216,77,.8);outline-offset:2px}',
  '.promo-go{color:var(--ink);font-weight:700;text-decoration:none}',
  '.promo-go:hover{text-decoration:underline}',
  '.promo-x{position:absolute;top:50%;right:8px;transform:translateY(-50%);width:32px;height:32px;border:0;border-radius:8px;background:none;color:var(--muted);font-size:20px;line-height:1;cursor:pointer}',
  '.promo-x:hover,.promo-x:focus-visible{color:var(--ink);background:rgba(255,255,255,.06);outline:none}',
  '.promo-bar[hidden]{display:none}',
  // the wordmark and the planet in the header are larger (the footer keeps its own size)
  'header .brand{font-size:44px;gap:14px}',
  'header .brand svg{width:66px;height:66px}',
  '@media (max-width:1239px){header .brand{font-size:36px;gap:12px}header .brand svg{width:56px;height:56px}}',
  '@property --nl-a{syntax:"<angle>";inherits:false;initial-value:0deg}',
  '/* the Next launch pill beside "Submit a tool" (nav.js counts down to the Monday opening on the launch clock): a gold border like the orbiting sale badge, with a gold light circling it; screens under 1040px (where the header would wrap) and phones get the floating orbit clock instead */',
  '.nl-pill{position:relative;display:inline-flex;flex-direction:column;justify-content:center;gap:2px;min-height:44px;padding:4px 14px;border:1px solid rgba(255,216,77,.6);border-radius:12px;background:linear-gradient(135deg,rgba(26,20,60,.95),rgba(16,26,60,.95));box-shadow:0 0 14px rgba(255,216,77,.3),0 0 30px rgba(160,123,255,.2);text-decoration:none;line-height:1.1}',
  '.nl-pill[hidden]{display:none}',
  '.nl-pill::before{content:"";position:absolute;inset:-1px;border-radius:13px;padding:2px;background:conic-gradient(from var(--nl-a),transparent 0deg,transparent 250deg,#ffd84d 320deg,#fff6c8 345deg,transparent 360deg);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none}',
  '@media (prefers-reduced-motion:no-preference){.nl-pill::before{animation:nl-spin 4s linear infinite}}',
  '@keyframes nl-spin{to{--nl-a:360deg}}',
  '.nl-pill-k{display:flex;align-items:center;gap:6px;font:600 9.5px var(--mono);letter-spacing:.18em;text-transform:uppercase;color:#c9d2ee}',
  '.nl-pill-k i{width:6px;height:6px;border-radius:50%;background:#ffd84d;box-shadow:0 0 8px #ffd84d}',
  '.nl-pill-t{font:800 15px var(--mono);color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}',
  '.nl-pill-t b{color:#ffd84d}',
  '.nl-pill:hover,.nl-pill:focus-visible{outline:none;box-shadow:0 0 0 2px rgba(255,216,77,.6),0 0 24px rgba(255,216,77,.4)}',
  '@media (max-width:1039px){.nl-pill{display:none}}',
  '@media (max-width:640px){.promo-use{display:none}.promo-bar{font-size:13px;justify-content:flex-start}}',
  // phones: a smaller wordmark and a two-line sale bar (no pill), so the first screen is not all header
  '@media (max-width:640px){header .brand{font-size:28px;gap:9px}header .brand svg{width:44px;height:44px}.promo-tag{display:none}.promo-bar{padding:8px 40px 8px 12px;gap:4px 12px;margin-bottom:8px}.promo-code{min-height:30px;padding:0 10px;font-size:13px}}',
  '@media (max-width:380px){header .brand{font-size:24px;gap:8px}header .brand svg{width:38px;height:38px}}',
  '.nav{position:relative}',
  '.mm{position:relative;display:flex;align-items:center}',
  '.mm-btn{display:inline-grid;place-items:center;width:28px;min-height:44px;margin-left:-2px;padding:0;border:0;background:none;color:var(--muted);cursor:pointer;border-radius:8px}',
  '.mm-btn svg{transition:transform .15s}',
  '.mm-btn:hover,.mm:hover>.mm-top,.mm.open>.mm-top{color:var(--ink)}',
  '.mm.open>.mm-btn svg{transform:rotate(180deg)}',
  '.mm-panel{display:none;position:absolute;z-index:50;top:calc(100% + 6px);left:-18px;width:min(460px,calc(100vw - 40px));padding:10px;border:1px solid var(--line);border-radius:16px;background:rgba(10,14,32,.97);box-shadow:0 24px 60px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.03) inset;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}',
  '.mm-panel::before{content:"";position:absolute;left:0;right:0;top:-10px;height:10px}',
  '.mm.open>.mm-panel{display:block}',
  'html:not(.nav-js) .mm:focus-within>.mm-panel{display:block}',
  '@media (hover:hover) and (width>=821px){.mm:hover>.mm-panel{display:block}.mm:hover>.mm-btn svg{transform:rotate(180deg)}}',
  '.nav .links .mm-panel a:not(.btn){display:block;padding:7px 10px;border-radius:9px;color:var(--ink);font-size:14.5px;line-height:1.35}',
  '.nav .links .mm-panel a:not(.btn):hover{background:rgba(143,166,255,.09);color:#fff}',
  '.nav .links .mm-panel a.mm-feat{display:flex;gap:12px;align-items:flex-start;padding:12px;margin-bottom:6px;background:linear-gradient(135deg,rgba(91,124,255,.16),rgba(160,123,255,.10));border:1px solid rgba(143,166,255,.22)}',
  '.nav .links .mm-panel a.mm-feat:hover{background:linear-gradient(135deg,rgba(91,124,255,.24),rgba(160,123,255,.16))}',
  '.mm-feat b{display:block;font:700 15px/1.3 var(--display);color:var(--ink)}',
  '.mm-feat small{display:block;margin-top:3px;font-size:13px;line-height:1.4;color:var(--muted)}',
  '.mm-ic{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:linear-gradient(135deg,#4258d8,#6840e0);box-shadow:0 6px 18px rgba(91,124,255,.35)}',
  '.mm-ic svg{fill:#fff}',
  '.mm-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:4px 10px;padding:4px 0}',
  '.mm-col{min-width:0}',
  '.mm-h{margin:8px 10px 4px;font:500 11px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}',
  '.nav .links .mm-panel a.mm-foot{margin-top:6px;padding-top:10px;border-top:1px solid var(--line);border-radius:0 0 9px 9px;color:var(--blue-l)}',
  // between the phone layout and 960px (where the search box appears) the right-hand menus hang from the header's right edge, so they
  // never run off the window
  '@media (821px<=width<=960px){.mm[data-menu=makers],.mm[data-menu=about]{position:static}#mm-makers,#mm-about{left:auto;right:0}}',
  '.mm-foot-row{display:flex;flex-wrap:wrap}.mm-foot-row a.mm-foot{flex:1 1 auto}',
  '.mm-cols .mm-col a{white-space:nowrap}',
  '.nsearch{position:relative;display:flex;align-items:center}',
  '.nsearch input{width:220px;min-height:40px;padding:8px 58px 8px 14px;border:1px solid var(--line);border-radius:999px;background:rgba(255,255,255,.04);color:var(--ink);font:inherit;font-size:14px}',
  '.nsearch input:focus{border-color:rgba(143,166,255,.55);background:rgba(255,255,255,.07)}',
  '.nsearch kbd{position:absolute;right:10px;padding:2px 6px;border:1px solid var(--line);border-radius:6px;font:500 11px/1.4 var(--mono);color:var(--muted);pointer-events:none}',
  '@media (max-width:960px){.nsearch{display:none}}',
  '@media (max-width:820px){.mm{position:static}.mm-panel{left:0;right:0;width:auto;top:100%}}',
  // phones: the logo and "Submit a tool" share the first row, the four menus take the second
  '@media (max-width:560px){.nav .links{flex-basis:100%;gap:2px 6px;justify-content:space-between}.nav .links>.btn{position:absolute;top:-3px;right:0;padding:9px 13px}.mm-btn{width:22px}}',
  // the four menu names fit one row down to a 320px phone: under 360px the arrows go and each name is a plain link to its page
  '@media (max-width:380px){.nav .links .mm-top{font-size:14px}.mm-btn{width:18px}}',
  '@media (max-width:359px){.mm-btn{display:none}}',
  '@media (prefers-reduced-motion:reduce){.mm-btn svg{transition:none}}',
  // the search icon in the phone header (2026-12-01 review: search was hidden behind the menu on small screens)
  '.m-search{display:none}',
  '@media (max-width:960px){.m-search{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;margin-left:auto;margin-right:8px;border:1px solid var(--line);border-radius:12px;color:var(--ink)}.m-search:hover{border-color:var(--blue-l)}}',
  '@media (max-width:560px){.m-search{position:absolute;top:0;right:124px;margin:0}}',
  // phones: the search icon and "Submit a tool" are pinned at the right of the logo row, so the wordmark takes the width left over
  // (100vw minus the page padding, both buttons and a gap); before 2026-12-13 the search icon covered "Orbia" below 414px
  '@media (max-width:560px){header .brand{font-size:clamp(17px,calc((100vw - 220px)/6.9),28px);gap:.3em}header .brand svg{width:1.55em;height:1.55em}}',
  '@media (max-width:360px){.nav .links>.btn{padding:9px 10px;font-size:13px}.m-search{right:104px;width:40px;height:40px}header .brand{font-size:clamp(17px,calc((100vw - 196px)/6.9),28px)}}',
].join('\n');

