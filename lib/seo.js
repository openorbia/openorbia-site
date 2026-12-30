// /sitemap.xml: the fixed pages plus one entry for every launch in the database, so new launches show up without a deploy.

import { esc } from './html.js';
import { TOOLS } from '../public/assets/tools.js';
import { lineupAnnouncedAt, launchClosesAt } from './time.js';
import { launchHasOtherCanonical } from './launch-canonical.js';
import { readSettings, isHidden } from './site-settings.js';
import { CATEGORY_PATHS, MAIN_CATEGORIES, categoryTools } from './categories.js';
import { COLLECTION_PATHS, COLLECTIONS, collectionTools } from './collections.js';
import { COMPARE_PATHS, COMPARISONS } from './compare.js';
import { ALTERNATIVE_PATHS, ALTERNATIVES } from './alternatives.js';
import { BEST, BEST_PATHS } from './best.js';
import { FINDER_PATHS } from './finder.js';
import { FREE_TO_TRY_PATHS } from './free-to-try.js';
import { DIRECTORY_PATHS } from './directories.js';
import { reportPaths } from './free-ai-index.js';
import { reportMonths, monthPath } from './monthly-report.js';
import { makerList } from './maker-handle.js';

const SITE = 'https://www.openorbia.com';

// Indexable pages that are not in the database (the 404 page is noindex and left out)
export const STATIC_PATHS = ['/', '/launches/', '/tools/', '/makers/', '/about/', '/why-openorbia/', '/guides/', '/how-we-check/', '/how-voting-works/', '/faq/', '/privacy/', '/terms/', '/security/', '/contact/', '/submit/', '/request/', '/free-ai-apis/', '/feeds/', '/hall-of-fame/', '/best-of-2026/', '/2026/', '/tools/utm-builder/', '/developers/', '/will-it-run/', '/try/', '/compare/', '/stack/', '/wanted/', '/embed/', '/stats/', '/verified-free/', '/free-ai-index/', '/free-ai-index/changes/', '/state-of-free-ai/', '/ai-freedom-index/', '/price-watch/', '/research/', '/press/', '/partners/', '/time-machine/', '/dependencies/', '/observatory/', '/hub/', '/students/'];

// The four main category pages (lib/categories.js), built from the Launch List, so they need no database either
export { CATEGORY_PATHS };

// Collection pages (lib/collections.js, e.g. /collection/self-hosted/), also built from the Launch List
export { COLLECTION_PATHS };

// Side-by-side comparison pages (lib/compare.js, e.g. /compare/open-webui-vs-librechat/), built from the same tool facts
export { COMPARE_PATHS };

// "Free alternatives to <paid tool>" pages (lib/alternatives.js, e.g. /alternatives/zapier/), built from the same tool facts
export { ALTERNATIVE_PATHS };

// /free-to-try/ (lib/free-to-try.js), only once it lists a tool: an empty list stays noindex and out of the sitemap
export { FREE_TO_TRY_PATHS };

// "Best free tools for a job" pages (lib/best.js, e.g. /best/free-ai-resume-builders/), built from the same tool facts
export { BEST_PATHS };

// One page per Launch List tool (public/assets/tools.js), so these never need a database
export const TOOL_PATHS = TOOLS.map(t => `/tool/${t.slug}/`);

// <lastmod> only where the date is real: a tool page changes when its facts are re-checked, so its lastChecked date (YYYY-MM-DD) is
// used. The other pages leave it out rather than guess; search engines ignore a lastmod that is not accurate.
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const TOOL_LASTMOD = Object.fromEntries(TOOLS.filter(t => ISO_DATE.test(t.facts.lastChecked || '')).map(t => [`/tool/${t.slug}/`, t.facts.lastChecked]));

// A compare, alternatives, category or collection page is built only from the facts of the tools it lists, so it changes when one of
// them is re-checked: its date is the newest lastChecked among those tools. No date is made up, and a page whose tools have none
// keeps no lastmod.
const newestChecked = tools => tools.map(t => t && t.facts && t.facts.lastChecked).filter(d => ISO_DATE.test(d || '')).sort().pop();
const builtFrom = (paths, toolsOf) => Object.fromEntries(paths.map((p, i) => [p, newestChecked(toolsOf(i))]).filter(([, d]) => d));
export const PAGE_LASTMOD = {
  ...builtFrom(COMPARE_PATHS, i => COMPARISONS[i].tools),
  ...builtFrom(ALTERNATIVE_PATHS, i => ALTERNATIVES[i].tools),
  ...builtFrom(BEST_PATHS, i => BEST[i].tools),
  ...builtFrom(CATEGORY_PATHS, i => categoryTools(MAIN_CATEGORIES[i])),
  ...builtFrom(COLLECTION_PATHS, i => collectionTools(COLLECTIONS[i])),
};
const LASTMOD = { ...PAGE_LASTMOD, ...TOOL_LASTMOD };

// weeks = finished Launch Weeks: their results pages (/launches/week-N/results/) are public and indexable (audit 2026-12-02)
// makers = maker profile handles worth indexing (lib/maker-profiles.js: two or more launches)
export function sitemapXml(slugs = [], weeks = [], makers = []) {
  const paths = [...STATIC_PATHS, ...CATEGORY_PATHS, ...COLLECTION_PATHS, ...COMPARE_PATHS, ...ALTERNATIVE_PATHS, ...BEST_PATHS, ...FINDER_PATHS, ...FREE_TO_TRY_PATHS, ...DIRECTORY_PATHS, ...reportPaths(), ...reportMonths().map(monthPath), ...TOOL_PATHS, ...slugs.map(s => `/launch/${encodeURIComponent(s)}/`), ...weeks.map(w => `/launches/week-${w}/results/`), ...makers.map(h => `/maker/${h}/`)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(p => `  <url><loc>${esc(SITE + p)}</loc>${LASTMOD[p] ? `<lastmod>${LASTMOD[p]}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
}

export async function sitemapResponse({ env, now = Date.now() }) {
  let slugs = [], weeks = [];
  try {
    const { results } = await env.DB.prepare('SELECT slug, launch_week, launch_date FROM launches ORDER BY launch_week, name COLLATE NOCASE').all();
    // a launch page is listed only once its week's lineup is announced (the Wednesday before launch day, lib/time.js)
    // and not once it names its /tool/ page as canonical (lib/launch-canonical.js): a sitemap lists only canonical addresses
    // and not while it is hidden from the admin dashboard (lib/site-settings.js)
    const settings = await readSettings(env.DB, { now });
    slugs = results.filter(r => now >= lineupAnnouncedAt(r.launch_date) && !launchHasOtherCanonical(r, now) && !isHidden(settings, r.slug)).map(r => r.slug);
    // a week's results page once its voting has closed
    weeks = [...new Set(results.filter(r => now > launchClosesAt(r.launch_date)).map(r => r.launch_week))].sort((a, b) => a - b);
  } catch { /* no database: the fixed pages are still worth listing */ }
  const makers = makerList(now).filter(m => m.count >= 2).map(m => m.handle);   // single-launch profiles are noindex
  return new Response(sitemapXml(slugs, weeks, makers), {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
