// The link lists the header menus (lib/header.js) and the footer site map (lib/footer.js) share, so the two always name the same pages
// with the same words in the same order. Change a list here and both follow; test/nav-links.test.js fails if they drift apart.
// Each entry is [href, label]; labels are markup (&amp; already escaped).

import { FOR_OPTIONS } from '../public/assets/tools.js';

export const CATEGORY_PAGES = [
  ['/category/productivity/', 'Productivity'],
  ['/category/automation-and-ai/', 'Automation &amp; AI'],
  ['/category/careers/', 'Careers'],
  ['/category/security/', 'Security'],
];

// The three Launch Week categories, then the extra audiences that have enough tools (LIVE_AUDIENCES in public/assets/tools.js)
// Since 2026-12-01 each audience and setup has its own page (/collection/<slug>/, lib/collections.js); the filtered Launch List
// views (?for=, ?setup=, ?local=) still work and stay linked from the Launch List itself
const AUDIENCE_PAGE = { biz: 'small-businesses', job: 'job-seekers', sec: 'security-teams', dev: 'developers', research: 'researchers-and-writers', creators: 'creators-and-marketers' };
export const AUDIENCE_LINKS = Object.entries(FOR_OPTIONS).map(([key, label]) => [AUDIENCE_PAGE[key] ? `/collection/${AUDIENCE_PAGE[key]}/` : `/launch-list/?for=${key}`, label.replace(/&/g, '&amp;')]);

export const SETUP_LINKS = [
  ['/collection/no-install/', 'No install'],
  ['/collection/desktop-apps/', 'Desktop app'],
  ['/collection/self-hosted/', 'Self-hosted'],
  ['/collection/local-ai/', 'Works with local AI'],
  ['/launch-list/?os=1', 'Open source only'],
  ['/will-it-run/', 'Will it run on my PC?'],
  ['/compare/', 'Compare tools'],
];

// More ways into the tools, after the category pages
export const MORE_TOOL_LINKS = [
  ['/tools/', 'Search all tools'],   // the search-first page of every tool (2026-12-01)
  ['/free-ai-apis/', 'Free AI APIs'],
  ['/categories/', 'All categories'],
];

export const LAUNCH_LINKS = [
  ['/launches/', 'This week’s launches'],
  ['/hall-of-fame/', 'Hall of Fame'],
  ['/how-voting-works/', 'How voting works'],
  ['/about/', 'About OpenOrbia'],   // one click from every page since 2026-12-01 (review: a trust-based site should show who runs it)
];

// Open data about the free tools and the launches: in the footer only (taken out of the header's Launches menu 2026-11-29, so
// the menu stays about launches; developers and journalists find these in the footer)
export const DATA_LINKS = [
  ['/free-ai-index/', 'Free AI Index'],
  ['/stats/', 'Open stats'],
  ['/developers/', 'Free JSON API'],
  ['/feeds/', 'RSS feeds'],
];

export const MAKER_LINKS = [
  ['/makers/', 'For makers'],
  ['/submit/', 'Submit a tool'],
  ['/how-we-check/', 'How we check tools'],
  ['/verified-free/', 'Verified Free standard'],
];

// What makers can use once they're listed, and the ideas people have asked for
export const MAKER_TOOL_LINKS = [
  ['/embed/', 'Embed on your blog'],
  ['/tools/utm-builder/', 'UTM link builder'],
  ['/wanted/', 'Free alternative wanted'],
  ['/directories/', 'Launch everywhere'],
];
