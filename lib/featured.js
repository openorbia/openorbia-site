// The four tools featured on the homepage: 1 small business, 1 job seekers, 1 security, 1 local AI (existing tools from the Launch List).
// Four since 2026-12-28 (founder: the homepage felt crowded); the second security slot was dropped.
// A tool ruled out for featured spots (featureOnHomepage: false, see canFeature) is never picked. Within a slot the best is the one with
// confidence "high" and no paid dependency, then no paid dependency, then confidence "high", then the rest; ties go to the order of the list.
// The picks are written into public/index.html by scripts/build-home.mjs, and a test fails when the page and this file disagree.

import { esc } from './html.js';
import { logo } from './pages.js';
import { canFeature, CATEGORIES } from '../public/assets/tools.js';
import { formatChecked, isTested, HOW_WE_CHECK } from '../public/assets/facts.js';

const tier = (tool, confidence) => {
  const high = confidence === 'high';
  const free = tool.facts.paidDeps && tool.facts.paidDeps.level === 'none';
  return high && free ? 0 : free ? 1 : high ? 2 : 3;
};

// tools: the Launch List tools; confidenceByRepo: { 'owner/repo': 'high' | 'medium' | 'low' } (it lives in data/free-facts.json, not on the page)
// -> [{ tool, role }] in the order they are shown
export function pickFeatured(tools, confidenceByRepo) {
  const taken = new Set();
  const best = (role, ok) => {
    const pool = tools.filter(t => canFeature(t) && !taken.has(t.slug) && ok(t));
    const winner = pool.map((t, i) => ({ t, i, k: tier(t, confidenceByRepo[t.repo]) })).sort((a, b) => a.k - b.k || a.i - b.i)[0];
    if (!winner) return null;
    taken.add(winner.t.slug);
    return { tool: winner.t, role };
  };
  // the narrow slots first, so the broad ones (local AI) cannot take their tool
  const pinned = PINNED_SEC.find(slug => tools.some(t => t.slug === slug && canFeature(t)));
  const sec1 = best('sec', t => t.category === 'sec' && (!pinned || t.slug === pinned));
  const job = best('job', t => t.category === 'job');
  const biz = best('biz', t => t.category === 'biz' && !t.localAI);
  const local = best('local', t => t.localAI);
  return [biz, job, sec1, local].filter(Boolean);
}

// The founder picks the first security tool: the first of these that can be featured (a tool that fails canFeature is skipped)
export const PINNED_SEC = ['garak', 'promptfoo'];

const ROLE_LABEL = { biz: CATEGORIES.biz, job: CATEGORIES.job, sec: CATEGORIES.sec, local: 'Works with local AI' };

// A compact card (2026-12-29, founder: the five-row fact tables looked odd): what it does, what is free, three chips (card, paid service, setup),
// the catch, then one link to all the facts. Every line comes from the tool's checked facts; a missing fact says "Not confirmed".
const CARD_CHIP = { no: 'No card', yes: 'Card needed' };
// paidDeps.level from the docs: none = nothing paid is needed, optional = a paid service is optional (lib facts.js ACCESS_LEVELS)
const PAID_CHIP = { none: 'No paid service', optional: 'Paid part optional', required: 'Needs a paid service' };
const txt = v => (typeof v === 'string' ? v.trim() : '');
export function renderFeatured(picks) {
  const card = ({ tool, role }) => {
    const f = tool.facts, href = `/tool/${esc(tool.slug)}/`;
    const free = txt(f.freeTier) || 'Not confirmed', catchText = txt(f.catch) || 'Not confirmed';
    const chips = [CARD_CHIP[f.cardRequired] || 'Card: not confirmed', PAID_CHIP[f.paidDeps && f.paidDeps.level] || 'Paid: not confirmed', txt(f.setup) || 'Setup: not confirmed'];
    const checked = formatChecked(f.lastChecked);
    const marks = [checked ? `<a class="mark mark-docs" href="${HOW_WE_CHECK}"><span aria-hidden="true">✓</span> Docs checked ${checked}</a>` : '',
      isTested(f) ? `<a class="mark mark-tested" href="${HOW_WE_CHECK}"><span aria-hidden="true">✓</span> Hands-on tested</a>` : ''].join('');
    return `<article class="ft" data-tool-slug="${esc(tool.slug)}"><div class="ft-top">${logo(tool, 40)}<div><span class="k">${esc(ROLE_LABEL[role])}</span>` +
      `<h3><a href="${href}">${esc(tool.name)}</a></h3></div></div>` +
      `<p class="ft-task">${esc(f.task)}</p>` +
      `<p class="ft-free" title="${esc(free)}"><b>Free:</b> ${esc(free)}</p>` +
      `<ul class="ft-chips">${chips.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` +
      `<p class="ft-catch" title="${esc(catchText)}"><b>Catch:</b> ${esc(catchText)}</p>` +
      `<div class="ft-foot"><a class="ft-more" href="${href}">See the facts <span aria-hidden="true">→</span></a>` +
      (f.firstResult ? `<a class="ft-first" href="${href}#fr-h">Try a first result <span aria-hidden="true">→</span></a>` : '') +
      (marks ? `<p class="marks">${marks}</p>` : '') + '</div></article>';
  };
  return picks.map(card).join('\n    ');
}
