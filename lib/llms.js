// /llms.txt and /llms-full.txt (https://llmstxt.org): a plain Markdown index of the Launch List for AI assistants and AI search.
// Built from public/assets/tools.js, like the tool pages, so they say nothing a page doesn't. `npm run build:home` writes them to
// public/; test/llms.test.js fails when the files don't match what this would write.
//
//   llms.txt       one line per tool (link, description, license, setup, free tier, catch), plus the key pages
//   llms-full.txt  every checked fact per tool, with the docs-checked date and the official sources

import { TOOLS, CATEGORIES, FOR_OPTIONS } from '../public/assets/tools.js';
import { listMetrics, runsFreeSentence, DATA_VERSION } from './metrics.js';
import { factRows, paidSummary, formatChecked, isTested, needsPaidService } from '../public/assets/facts.js';
import { FOUNDER } from './footer.js';
import { MAIN_CATEGORIES } from './categories.js';
import { PRESS, pressDate } from './press.js';
import { NOT_AN_AUDIT, RECHECK_POLICY } from './how-we-check.js';
import { BEST, bestHref } from './best.js';

const SITE = 'https://www.openorbia.com';
const one = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const fact = (t, key) => one((factRows(t.facts).find(r => r.key === key) || {}).value) || 'Not confirmed';

const header = full => `# OpenOrbia

> OpenOrbia lists free AI tools for small businesses, job seekers and security teams: open source, or a real free plan with no trial and no card to sign up. Any paid service a tool needs is shown up front. Each tool's free tier, card requirement, data location, setup, paid parts and biggest catch are checked against its official docs, with the date shown.

- Zero pay-to-play rankings. Every tool must pass our free-tier verification before it can ever be listed or featured. No affiliate links. A tool never pays to be listed.
- ${RECHECK_POLICY}
- "Not confirmed" means the official docs did not say; it is not a yes or a no.
- ${NOT_AN_AUDIT}
- Tools are "Docs checked" unless marked "Hands-on tested", which OpenOrbia gives only to tools it has actually run.
- Each tool page is the source of truth for its facts: ${SITE}/tool/<slug>/. ${full ? `The short index is ${SITE}/llms.txt.` : `Every fact for every tool is in ${SITE}/llms-full.txt.`}

${profile()}`;

// "About OpenOrbia": the facts an assistant needs to describe the site itself. Every number is counted from the Launch List,
// like the About page, so it can't go stale.
function profile() {
  const audiences = Object.values(FOR_OPTIONS).map(a => a.toLowerCase());
  return `About OpenOrbia:

- Website: ${SITE}/ (the About page is ${SITE}/about/)
- What it is: a free AI tools discovery platform. It lists free AI tools, checks what is genuinely free against each tool's official docs, and runs Launch Week, a free weekly launch for new AI tools.
- Tools listed: ${TOOLS.length}, in the list version of ${DATA_VERSION}. ${runsFreeSentence()}. ${listMetrics().noCard} need no payment card, ${listMetrics().localAI} can run on your own computer, ${listMetrics().openSource} are open source
- Categories: ${MAIN_CATEGORIES.map(c => c.key).join(', ')}
- Audiences: ${audiences.slice(0, -1).join(', ')} and ${audiences.at(-1)}
- Founder: ${FOUNDER.name}\n${PRESS.map(a => `- Featured in ${a.outlet}: "${a.title}", ${pressDate(a.date)} (${a.url})`).join('\n')}
- Cost: free to use, and launching a tool is free. Nobody can pay to be listed, to launch, or for a rank, a vote, a check result or a badge. Two things are paid, both optional and labeled: Launchpad Boost (a 7-day homepage spotlight labeled Promoted, which never changes a rank or vote) and a directory-submission service to other sites. Details: ${SITE}/about/#paid-h
- What it offers: the tool directory (${SITE}/tools/), Launch Week with community voting (${SITE}/launches/), the Hall of Fame of Launch Week winners (${SITE}/hall-of-fame/), Find my free setup (${SITE}/request/), side-by-side comparisons (${SITE}/compare/), open stats (${SITE}/stats/), Atom and JSON feeds (${SITE}/feeds/) and free tool submissions (${SITE}/submit/)
- Open data: the Free AI Index at ${SITE}/free-ai-index/ (JSON: ${SITE}/api/free-ai-index.json) and the Tools API at ${SITE}/api/tools.json
`;
}

const PAGES = `## Pages

- [How we check tools](${SITE}/how-we-check/): listing rules, what each fact means, how often tools are rechecked, and what the checks don't cover
- [All tools](${SITE}/tools/): every listed tool, filterable by audience, setup, open source and local AI
- [Self-hosted AI tools](${SITE}/collection/self-hosted/): tools you run on your own server or computer
- [Free AI APIs](${SITE}/free-ai-apis/): free tiers of AI model APIs, checked against each provider's own pages
- [Guides](${SITE}/guides/): comparisons, free AI APIs, local AI memory needs and free alternatives to paid tools, in one place
${BEST.map(p => `- [${p.h1.replace(/<[^>]+>/g, '')}](${SITE}${bestHref(p)}): ${p.tools.length} free tools for ${p.job}, side by side with the catch`).join('\n')}
- [This week's launches](${SITE}/launches/): Launch Week, new tools every Monday
- [Tools API](${SITE}/developers/): every tool and its checked facts as read-only JSON, at ${SITE}/api/tools.json

## Optional

- [For makers](${SITE}/makers/): how to submit and launch a tool
- [FAQ](${SITE}/faq/)
`;

const byCategory = () => Object.entries(CATEGORIES).map(([key, label]) => [label, TOOLS.filter(t => t.category === key)]);
const marks = t => [t.localAI ? 'works with local AI' : '', t.founder ? "built by OpenOrbia's founder" : '', isTested(t.facts) ? 'hands-on tested' : ''].filter(Boolean);

export function llmsTxt() {
  const line = t => `- [${t.name}](${SITE}/tool/${t.slug}/): ${one(t.description)} License: ${one(t.license)}. Setup: ${fact(t, 'setup')}. Free tier: ${fact(t, 'freeTier')}. The catch: ${fact(t, 'catch')}${marks(t).length ? ` (${marks(t).join(', ')})` : ''}`;
  return `${header(false)}
${byCategory().map(([label, tools]) => `## ${label}\n\n${tools.map(line).join('\n')}\n`).join('\n')}
${PAGES}`;
}

export function llmsFullTxt() {
  const block = t => {
    const f = t.facts, sources = (f.sources || []).filter(u => String(u).startsWith('https://'));
    const rows = [
      ['Page', `${SITE}/tool/${t.slug}/`], ['Source code', t.github || 'Not published (closed source)'], ['License', one(t.license)],
      ['Free tier', fact(t, 'freeTier')], ['Card required', fact(t, 'cardRequired')], ['Your data', fact(t, 'dataLocation')],
      ['Setup', fact(t, 'setup')], ['Paid service', paidSummary(f) || 'Not confirmed'], ['The catch', fact(t, 'catch')],
      ['Helps you', one(f.task) || 'Not confirmed'], ['Local AI', t.localAI ? 'Works with local AI' : 'Not listed'],
      ['Facts checked against the docs', formatChecked(f.lastChecked) || 'Not confirmed'],
      ['Hands-on tested by OpenOrbia', isTested(f) ? formatChecked(f.testedOn) : 'No'],
    ];
    if (t.founder) rows.push(['Note', "Built by Khaja Syed, OpenOrbia's founder; kept off the Launch Week leaderboard"]);
    return `### ${t.name}

${one(t.description)}

${rows.map(([k, v]) => `- ${k}: ${v}`).join('\n')}${sources.length ? `\n- Official sources: ${sources.join(', ')}` : ''}
`;
  };
  return `${header(true)}
${byCategory().map(([label, tools]) => `## ${label}\n\n${tools.map(block).join('\n')}`).join('\n')}
${PAGES}`;
}
