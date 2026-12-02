// The link lists the header menus (lib/header.js) and the footer (lib/footer.js) share, so the two always name the same pages with the
// same words in the same order. Change a list here and both follow; test/nav-links.test.js fails if they drift apart.
// Each entry is [href, label]; labels are markup (&amp; already escaped).
//
// Since 2026-12-02 the site is organized around three things: Discover the tools, Launch every Monday, and Trust (how every fact is
// checked). The header has four menus (Tools, Launches, For makers, About) and the footer five columns (Tools, Launches, Makers, Guides,
// Company). Audiences and setups are filter chips on /tools/ and have their own collection pages, so they are not in the menus.

import { FOR_OPTIONS } from '../public/assets/tools.js';

export const CATEGORY_PAGES = [
  ['/category/productivity/', 'Productivity'],
  ['/category/automation-and-ai/', 'Automation &amp; AI'],
  ['/category/careers/', 'Careers'],
  ['/category/security/', 'Security'],
];

// Help choosing a tool: in the Tools menu and the footer's Guides column
export const GUIDE_LINKS = [
  ['/compare/', 'Compare tools'],
  ['/free-ai-apis/', 'Free AI APIs'],
  ['/will-it-run/', 'Will it run on my PC?'],
  ['/request/', 'Find my free setup'],
];

export const LAUNCH_LINKS = [
  ['/launches/', 'This week’s launches'],
  ['/hall-of-fame/', 'Hall of Fame'],
  ['/how-voting-works/', 'How voting works'],
];

export const MAKER_LINKS = [
  ['/makers/', 'Launch your tool'],
  ['/submit/', 'Submit a tool'],
  ['/directories/', 'Launch everywhere'],
  ['/embed/', 'Embed on your blog'],
  ['/tools/utm-builder/', 'UTM link builder'],
];

// Who runs OpenOrbia and why its facts can be trusted (2026-12-01 review: a trust-based site should show who runs it)
export const ABOUT_LINKS = [
  ['/about/', 'About OpenOrbia'],
  ['/how-we-check/', 'How we check tools'],
  ['/verified-free/', 'Verified Free standard'],
  ['/free-ai-index/', 'Free AI Index'],
  ['/stats/', 'Open stats'],
  ['/faq/', 'FAQ'],
];

// ---- the browse links on /categories/ (lib/categories-index.js); not in the header or footer since 2026-12-02 ----
const AUDIENCE_PAGE = { biz: 'small-businesses', job: 'job-seekers', sec: 'security-teams', dev: 'developers', research: 'researchers-and-writers', creators: 'creators-and-marketers' };
export const AUDIENCE_LINKS = Object.entries(FOR_OPTIONS).map(([key, label]) => [AUDIENCE_PAGE[key] ? `/collection/${AUDIENCE_PAGE[key]}/` : `/tools/?for=${key}`, label.replace(/&/g, '&amp;')]);

export const SETUP_LINKS = [
  ['/collection/no-install/', 'No install'],
  ['/collection/desktop-apps/', 'Desktop app'],
  ['/collection/self-hosted/', 'Self-hosted'],
  ['/collection/local-ai/', 'Works with local AI'],
  ['/tools/?os=1', 'Open source only'],
  ['/will-it-run/', 'Will it run on my PC?'],
  ['/compare/', 'Compare tools'],
];

export const MORE_TOOL_LINKS = [
  ['/tools/', 'Search all tools'],
  ['/free-ai-apis/', 'Free AI APIs'],
];

// the lists the header and the footer both show, in this order (test/nav-links.test.js)
export const SHARED_LISTS = { CATEGORY_PAGES, GUIDE_LINKS, LAUNCH_LINKS, MAKER_LINKS, ABOUT_LINKS };
