// The link lists the header menus (lib/header.js) and the footer (lib/footer.js) share, so the two always name the same pages with the
// same words in the same order. Change a list here and both follow; test/nav-links.test.js fails if they drift apart.
// Each entry is [href, label]; labels are markup (&amp; already escaped).
//
// Since 2026-12-02 the site is organized around three things: Discover the tools, Launch every Monday, and Trust (how every fact is
// checked). The header has four menus (Tools, Launches, For makers, About) and the footer five columns (Tools, Launches, Makers, Guides,
// Company). Audiences and setups are filter chips on /tools/ and have their own collection pages, so they are not in the menus.
// /categories/ redirects to /tools/ since 2026-12-02 (functions/categories/index.js).

export const CATEGORY_PAGES = [
  ['/category/productivity/', 'Productivity'],
  ['/category/automation-and-ai/', 'Automation &amp; AI'],
  ['/category/careers/', 'Careers'],
  ['/category/security/', 'Security'],
];

// Help choosing a tool: in the Tools menu and the footer's Guides column
export const GUIDE_LINKS = [
  ['/hub/', 'AI Hub'],   // every way to find a free tool, by kind of job (lib/hub.js)
  ['/guides/', 'All guides'],   // the guides page (lib/guides.js)
  ['/compare/', 'Compare tools'],
  ['/free-ai-apis/', 'Free AI APIs'],
  ['/will-it-run/', 'Will it run on my PC?'],
  ['/request/', 'Find my free setup'],
];
// More help choosing, in the footer's Guides column only (the menus keep at most six links a column)
export const MORE_GUIDE_LINKS = [
  ['/finder/', 'AI Finder'],   // a goal in plain words becomes a free workflow (lib/finder.js; also on /hub/ and /guides/)
  ['/try/', 'Try AI in your browser'],
  ['/workspace/', 'My Workspace'],
  ['/students/', 'Free AI for students'],   // free, no card, browser or desktop, where your data goes (lib/students.js)
];

export const LAUNCH_LINKS = [
  ['/launches/', 'This week’s launches'],
  ['/hall-of-fame/', 'Hall of Fame'],
  ['/best-of-2026/', 'Best of 2026'],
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

// the lists the header and the footer both show, in this order (test/nav-links.test.js)
export const SHARED_LISTS = { CATEGORY_PAGES, GUIDE_LINKS, LAUNCH_LINKS, MAKER_LINKS, ABOUT_LINKS };
