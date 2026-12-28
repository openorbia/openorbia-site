// GET /api/tools.json: the whole Launch List as JSON, read-only, for scripts and AI agents (documented at /developers/).
// Built only from public/assets/tools.js, the same facts the tool pages show; no database, no request data, nothing stored. The shape
// is versioned (API_VERSION): add fields freely, but rename or remove one only with a new version.

import { TOOLS, CATEGORIES, LIVE_AUDIENCES, FOR_OPTIONS, inAudience } from '../public/assets/tools.js';
import { scorecardFor } from './scorecard.js';
import { factRows, isTested } from '../public/assets/facts.js';

const SITE = 'https://www.openorbia.com';
export const API_VERSION = 1;
export const API_PATH = '/api/tools.json';

// One tool, with the facts both as raw values (for filtering) and as the words the tool page shows (for reading)
export function apiTool(t) {
  const f = t.facts || {};
  const shown = Object.fromEntries(factRows(f).map(r => [r.key, r.value]));
  return {
    slug: t.slug,
    name: t.name,
    description: t.description,
    audience: t.category,
    audience_name: CATEGORIES[t.category] || null,
    // every audience view the tool is in on /tools/ (?for=<key>): its one category above, plus the browsing audiences (dev, research,
    // creators). Keys and names as FOR_OPTIONS lists them; `audience` stays the single category for scripts that read it.
    audiences: Object.keys(FOR_OPTIONS).filter(k => inAudience(k, t.name, t.category)),
    license: t.license || null,
    works_with_local_ai: !!t.localAI,
    built_by_openorbia_founder: !!t.founder,
    url: `${SITE}/tool/${t.slug}/`,
    website: t.website || null,
    github: t.github || null,
    facts: {
      free_tier: shown.freeTier || null,
      card_required: ['yes', 'no'].includes(f.cardRequired) ? f.cardRequired : 'not_confirmed',
      account_required: ['yes', 'no'].includes(f.account) ? f.account : 'not_confirmed',
      your_data: shown.dataLocation || null,
      setup: shown.setup || null,
      catch: shown.catch || null,
      paid_dependencies: f.paidDeps ? { level: f.paidDeps.level || null, what: f.paidDeps.what || null } : null,
      task: f.task || null,
      skill_level: f.level || null,
      last_checked: /^\d{4}-\d{2}-\d{2}$/.test(f.lastChecked || '') ? f.lastChecked : null,
      hands_on_tested: isTested(f) ? { by: f.testedBy, on: f.testedOn } : null,
      sources: (f.sources || []).filter(u => String(u).startsWith('https://')),
    },
    // OpenSSF Scorecard (lib/scorecard.js): an independent, automated maintenance score, not an audit and not our check; null when
    // the repository isn't scanned or the scan is old
    openssf_scorecard: (sc => sc ? { score: sc.score, scanned: sc.date, url: sc.url, note: 'Independent maintenance score, not a security audit' } : null)(scorecardFor(t)),
  };
}

export function toolsApiBody() {
  return {
    version: API_VERSION,
    source: `${SITE}/tools/`,
    docs: `${SITE}/developers/`,
    note: 'Facts are checked against each tool\'s official docs (see sources). "not_confirmed" or null means the docs do not say. Free tiers change: check the source before you rely on one.',
    count: TOOLS.length,
    tools: TOOLS.map(apiTool),
  };
}

export function toolsApiResponse() {
  return new Response(JSON.stringify(toolsApiBody(), null, 1), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=3600',
      // public, read-only data with no cookies or credentials: any site or agent may read it
      'access-control-allow-origin': '*',
    },
  });
}
