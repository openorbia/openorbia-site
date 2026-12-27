// How OpenOrbia makes money: one source for the wording on /about/, /how-we-check/, the FAQ and llms.txt, so the pages can't disagree.
//
// BOOST_OFFERED says whether Launchpad Boost is on sale. It must match the BOOST_ENABLED setting in Cloudflare Pages (lib/boost.js):
// the static pages are built without the Pages settings, so they can't read it. Turn both on together; until then every page says
// Boost isn't offered, instead of describing a paid spotlight nobody can buy (an outside review on 2026-12-26 read that as a conflict
// with "nobody can buy a rank").
export const BOOST_OFFERED = false;

// What money can never buy: the same list everywhere
export const NEVER_FOR_SALE = [
  'Being listed, launching, or a Launch Week slot',
  'A rank, an upvote, a Hall of Fame place or a homepage "featured" pick',
  'The order of search results, the /tools/ list, the Finder, the API or the MCP server: a promoted tool is never placed in them',
  'A check result: a Free fact, a catch, the Verified Free standard, the Transparency Badge or an AI Freedom Index grade',
  'What our research says about a tool',
];

export const BOOST_LINE = BOOST_OFFERED
  ? 'Launchpad Boost: a 7-day spotlight row on the homepage, labeled Promoted, for a tool that is already listed and passed the same free-tier check as every other tool. It is a placement, not a rank: it appears only in that one labeled row, never in search results, the /tools/ list or rankings, and it never changes a check result, rank or vote.'
  : 'Launchpad Boost (not offered right now): if we ever open it, it will be a 7-day spotlight row on the homepage, labeled Promoted, only for a tool already listed that passed the same free-tier check. It would appear only in that one labeled row, never in search results, the /tools/ list or rankings, and would never change a check result, rank or vote. We will say so on this page before it opens.';

export const DIRECTORY_LINE = 'Directory submissions: an optional, separate service where we submit a maker\'s product to other launch sites and directories. It has no effect on anything on OpenOrbia.';

// One sentence for short places (FAQ, llms.txt)
export const MONEY_SUMMARY = BOOST_OFFERED
  ? 'Browsing and launching are free, and nobody can pay to be listed, to launch, or for a rank, a vote, a search position or a check result. Two things are paid, both optional and labeled: a 7-day homepage spotlight labeled Promoted (Launchpad Boost), and a separate service that submits a maker\'s product to other directories.'
  : 'Browsing and launching are free, and nobody can pay to be listed, to launch, or for a rank, a vote, a search position or a check result. Today the only paid thing is an optional, separate service that submits a maker\'s product to other directories; it has no effect on OpenOrbia. Nothing on the site is promoted or sponsored.';
