// /tool/<slug>/: one page per Launch List tool, built from public/assets/tools.js (no database).
// Pure render function plus a Response wrapper, like lib/pages.js.

import { esc, categoryName, longNameClass } from './html.js';
import { isVerified, claimPath } from './claim.js';
import { asset } from './asset-versions.js';
import { siteUpLabel } from './site-status.js';
import { scorecardFor, SCORECARD_NOTE } from './scorecard.js';

// On every Security tool page: these tools scan, probe or attack systems, so say plainly where they may be used
export const SEC_NOTICE = '<p class="tool-note tool-legal"><b>Use it only where you are allowed to.</b> Run security testing tools only against systems you own or have written permission to test. Testing other people’s systems without permission is illegal in most countries.</p>';
import { layout } from './layout.js';
import { NOT_AN_AUDIT_SHORT } from './how-we-check.js';
import { categoriesForTool, categoryHref } from './categories.js';
import { logo, chips, factsBox } from './pages.js';
import { toolCardImage } from './og-cards.js';
import { toolBySlug, alternatives, toolHref } from '../public/assets/tools.js';
import { alternativesListing, alternativeHref } from './alternatives.js';
import { freeAlternatives, wantsFreeAlternatives } from './free-alternatives.js';
import { renderPricingLinks } from './pricing-links.js';
import { verifiedLine, verifiedMissLine } from './verified-free.js';
import { recordSection } from './tool-record.js';
import { renderFirstResult } from './first-result.js';
import { stuckCard } from './stuck-help.js';
import { feedbackCard } from './feedback.js';
import { COMMUNITY, COMMUNITY_OPEN } from './footer.js';
import { needsPaidService, paidSummary, accessTypeLabel, NEEDS_PAID_LABEL, FACT_LEVEL_LABELS, formatChecked, isTested, factRows } from '../public/assets/facts.js';
import { comparisonsFor, compareHref } from './compare.js';
import { bestListing, bestHref } from './best.js';
import { RAM_NEEDS } from './ram-needs.js';
import { removedToolRedirect } from './removed-tools.js';

// Tools with a demo on /try/ that runs that very tool or model on the visitor's device (lib/try.js): slug -> the demo's anchor
export const TRY_ON = { 'transformers-js': 'find', whisper: 'speech' };

const MAX_DESCRIPTION = 158;

// Short enough not to be cut in search results (about 60 characters): "Is Agentic Security free? The catch and setup | OpenOrbia"
// A long name gets the short form, so every title stays within the 60 characters search results show (added 2026-12-01)
export const toolTitle = tool => { const t = `Is ${tool.name} free? The catch and setup | OpenOrbia`; return t.length <= 60 ? t : `Is ${tool.name} free? The catch | OpenOrbia`; };

// A description for search results that is different on every page: the tool's own free tier, card and catch. The check date
// is on the page; leaving it out here keeps room for the catch.
export function toolDescription(tool) {
  const f = tool.facts;
  const card = { yes: 'A card is required', no: 'No card required' }[f.cardRequired];
  const parts = [f.freeTier, card, f.catch ? `The catch: ${f.catch}` : ''].filter(Boolean);
  const text = `${tool.name}: ${parts.join('. ')}.`;
  if (text.length <= MAX_DESCRIPTION) return text;
  const cut = text.slice(0, MAX_DESCRIPTION - 1);
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

// "Paid parts and sources": how deep the facts go, what (if anything) costs money, what it helps you do, and the official pages
// they came from. It sits right under the Free facts, which come from the same docs.
function docsFacts(tool) {
  const f = tool.facts, paid = paidSummary(f);
  if (!paid && !f.task && !(f.sources || []).length) return '';
  const source = url => { try { const u = new URL(url); return `${u.hostname.replace(/^www./, '')}${u.pathname === '/' ? '' : u.pathname}${u.hash}`; } catch { return url; } };
  const sources = (f.sources || []).filter(u => String(u).startsWith('https://'));
  return `<section class="about docs-facts" aria-labelledby="docs-h"><h2 id="docs-h">Paid parts and sources</h2>
  <dl class="facts">
    ${paid ? `<div><dt>Paid service</dt><dd>${esc(paid)}</dd></div>` : ''}
    ${f.task ? `<div class="wide"><dt>Helps you</dt><dd>${esc(f.task)}</dd></div>` : ''}
  </dl>
  ${sources.length ? `<p class="tool-note">Read from the official docs: ${sources.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(source(u))}</a>`).join(', ')}</p>` : ''}
</section>`;
}

// The OpenSSF Scorecard line (lib/scorecard.js): an outside, automated maintenance score, worded so it never reads as our check or an audit
function scoreLine(tool) {
  const sc = scorecardFor(tool);
  if (!sc) return '';
  return `<p class="vf sig" title="${esc(SCORECARD_NOTE)}"><span aria-hidden="true">◆</span><span>OpenSSF Scorecard ${esc(sc.score.toFixed(1))}/10 · <a href="${esc(sc.url)}" target="_blank" rel="noopener">independent maintenance score</a>, scanned ${esc(sc.label)}. Not an audit.</span></p>`;
}

// The "At a glance" panel beside the facts: the plain details, and how the facts were checked. "Checked against docs" and
// "Hands-on tested" are two separate lines on purpose: reading the docs is not the same as running the tool.
function glance(tool, link) {
  const f = tool.facts, category = categoryName(tool.category), checked = formatChecked(f.lastChecked), uses = categoriesForTool(tool);
  const level = FACT_LEVEL_LABELS[f.level] || '';
  const row = (dt, dd) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;
  return `<aside class="tool-side" aria-labelledby="side-h"><h2 id="side-h">At a glance</h2>
    <dl class="side-dl">
      ${row('License', esc(tool.license))}
      ${row('For', `<a href="/tools/?for=${esc(tool.category)}">${esc(category)}</a>`)}
      ${uses.length ? row('Use cases', uses.map(c => `<a href="${categoryHref(c)}">${esc(c.key)}</a>`).join(', ')) : ''}
      ${level ? row('Skill level', esc(level)) : ''}
      ${row('Local AI', tool.localAI ? 'Works with local AI' : 'Not listed')}
      ${tool.github ? row('Source', `<a href="${esc(tool.github)}" data-tool="${esc(tool.slug)}" target="_blank" rel="noopener">${esc(tool.repo)}</a>`) : row('Source', 'Not published (closed source)')}
    </dl>
    <div class="verify">
      <p class="vf ok"><span aria-hidden="true">✓</span><span>Facts checked against the official docs</span></p>
      ${isTested(f) ? '<p class="vf ok"><span aria-hidden="true">✓</span><span>Hands-on tested by OpenOrbia</span></p>' : '<p class="vf no"><span aria-hidden="true">○</span><span>Not hands-on tested yet</span></p>'}
      <p class="vf no"><span aria-hidden="true">○</span><span>${esc(NOT_AN_AUDIT_SHORT)}</span></p>
      ${scoreLine(tool)}
      <a href="/how-we-check/">How we check tools</a>
      <a href="/how-we-check/#scope-h">What we don't check</a>
    </div>
    ${link}
  </aside>`;
}

export const reportLine = tool => `<p class="tool-note tool-report">Something changed or didn't work? <a href="/contact/?tool=${encodeURIComponent(tool.slug)}">Report it</a></p>`;

const altCard = t => `<li><a class="alt" href="/tool/${esc(t.slug)}/">${logo(t, 40)}<span><b>${esc(t.name)}</b><span class="alt-d">${esc(t.description)}</span></span></a></li>`;

// "Quick facts" (was "Before you launch" until 2026-12-01: "launch" means Launch Week on this site): the facts a visitor needs before following the link, all from what is already on the page (the Free facts and the
// docs-stated RAM need), each "Not confirmed" when we have no value. Nothing here is new data.
// The Free facts rows Quick facts already shows, so the Free facts box below leaves them out (2026-12-25: each fact once per page)
const QUICK_FACT_KEYS = ['cardRequired', 'account', 'dataLocation', 'setup'];
export function beforeYouLaunch(tool) {
  const f = tool.facts, shown = Object.fromEntries(factRows(f).map(r => [r.key, r.value]));
  const ram = RAM_NEEDS.find(n => n.slug === tool.slug);
  const ramText = ram ? [ram.minGB ? `${ram.minGB} GB minimum` : '', ram.recommendedGB ? `${ram.recommendedGB} GB recommended` : ''].filter(Boolean).join(', ') : '';
  const item = (k, v) => `<div><dt>${k}</dt><dd>${esc(v || 'Not confirmed')}</dd></div>`;
  return `<section class="about launch-strip" aria-labelledby="bl-h"><h2 id="bl-h">Quick facts</h2>
  <dl class="bl">${item('Plans', accessTypeLabel(f))}${item('Card required', shown.cardRequired)}${shown.account ? item('Account required', shown.account) : ''}${item('Your data', shown.dataLocation)}${item('Setup', shown.setup)}${ramText ? item('Memory (RAM)', ramText) : ''}</dl>
  <p class="bl-go"><a class="btn ghost" href="/compare/?tools=${esc(tool.slug)}">Compare with other tools</a></p>
</section>`;
}

export function renderTool(tool, { verified = false } = {}) {
  const f = tool.facts;
  // links go straight to the tool, so it gets a real link; data-tool lets public/assets/click-beacon.js count the follow (a count per tool per day, nothing else)
  const links = [`<a class="btn pri" href="${esc(toolHref(tool))}" data-tool="${esc(tool.slug)}" target="_blank" rel="noopener">${tool.website ? 'Visit website' : 'View on GitHub'} ↗</a>`];

  // The trust level at a glance, beside the name (2026-12-01 review): docs-checked with its date, and hands-on tested only when it is
  const trust = (formatChecked(f.lastChecked) ? `<a class="tg chk" href="/how-we-check/"><span aria-hidden="true">✓</span> Docs checked ${esc(formatChecked(f.lastChecked))}</a>` : '')
    + (isTested(f) ? '<a class="tg chk" href="/how-we-check/"><span aria-hidden="true">✓</span> Hands-on tested</a>' : '')
    + (verified ? `<a class="tg vmk" href="${claimPath(tool.slug)}" title="The maker linked to this page from the tool's own site or README"><span aria-hidden="true">✓</span> Verified maker</a>` : '')
    + (siteUpLabel(tool.slug) ? `<span class="tg up" title="The tool's own site answered at our weekly check"><span class="up-dot" aria-hidden="true"></span> Site up · checked ${esc(siteUpLabel(tool.slug))}</span>` : '');
  const tags = trust + chips(tool, { category: false })
    + (tool.localAI ? '<span class="tg loc">Works with local AI</span>' : '')
    + (needsPaidService(f) ? `<span class="tg paid">${NEEDS_PAID_LABEL}</span>` : '')
    + (tool.founder ? '<span class="tg fnd">Built by Khaja Syed, OpenOrbia\'s founder</span>' : '');
  const notConfirmed = f.cardRequired === 'unknown'
    ? '<p class="tool-note">"Not confirmed" means we could not verify from the tool\'s public docs whether a card is needed. Check the tool\'s own site before you sign up.</p>' : '';
  const founderNote = tool.founder
    ? '<p class="tool-note">OpenOrbia\'s founder built this tool. It is labeled on every page and kept off the Launch Week leaderboard.</p>' : '';
  const category = categoryName(tool.category);
  const freeAlts = wantsFreeAlternatives(tool) ? freeAlternatives(tool) : [];
  const alts = alternatives(tool);
  // /compare/ pages this tool is in (lib/compare.js). A compared tool shares its audience and a job with another tool, so it always
  // has Alternatives, and the links sit in that section (test/compare.test.js checks every compared tool page links its comparisons)
  const compares = comparisonsFor(tool);
  // under the facts and under the First useful result: /contact/?tool=<slug> starts a correction email for this tool
  const report = reportLine(tool);
  // makers claim their listing (lib/claim.js); once verified, the same page lets them send us changes
  // The page is a static file (lib/static-pages.js), so a claim verified after the deploy is shown by public/assets/maker-tag.js
  const claim = `<p class="tool-note tool-claim" data-claim="${esc(tool.slug)}">${verified ? 'The maker of this tool is verified.' : 'Built this tool?'} <a href="${claimPath(tool.slug)}">${verified ? 'Maker: send us a change' : 'Claim this listing'}</a></p>${verified ? '' : `<script src="${asset('maker-tag.js')}" defer></script>`}`;
  const firstResult = renderFirstResult(f.firstResult, tool.slug);

  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/tools/">Tools</a><span aria-hidden="true">/</span><a href="/tools/?for=${esc(tool.category)}">${esc(category)}</a><span aria-hidden="true">/</span><span>${esc(tool.name)}</span></nav>
<section class="lhero">
  <div class="lhero-main">
    ${logo(tool, 84)}
    <div class="lhero-text">
      <div class="chips">${tags}</div>
      <h1${longNameClass(tool.name)}>${esc(tool.name)}</h1>
      <p class="tagline">${esc(tool.description)}</p>
    </div>
  </div>
</section>
${beforeYouLaunch(tool)}
<div class="actions" data-recent="${esc(tool.slug)}">${links.join('')}<button class="btn ghost ws-save" type="button" data-save="${esc(tool.slug)}" aria-pressed="false" hidden>☆ Save</button>${TRY_ON[tool.slug] ? `<a class="btn ghost try-it" href="/try/#${TRY_ON[tool.slug]}">▶ Try it in your browser</a>` : ''}${alts.length ? '<a class="btn ghost" href="#alt-h">See alternatives</a>' : ''}</div>
<div class="tool-grid">
  <div class="tool-main">
    ${firstResult ? `${firstResult}\n    ${report}\n    ${feedbackCard(tool)}\n    ${stuckCard(tool, f.firstResult.steps.length)}` : ''}
    ${factsBox(f, { skip: QUICK_FACT_KEYS, date: false })}
    ${report}${claim}
    <p class="tool-note tool-alert"><a href="/alerts/${esc(tool.slug)}/" rel="nofollow">Email me when ${esc(tool.name)}'s free plan or price changes</a></p>
    ${verifiedLine(tool)}${verifiedMissLine(tool)}
    ${renderPricingLinks(tool)}
    ${tool.category === 'sec' ? SEC_NOTICE : ''}
    ${notConfirmed}
    ${docsFacts(tool)}
    ${recordSection(tool)}
    ${founderNote}
    ${firstResult ? '' : `${feedbackCard(tool)}\n    ${stuckCard(tool)}`}
  </div>
  ${glance(tool, links[0])}
</div>
${freeAlts.length ? `<section class="alts free-alts" aria-labelledby="falt-h"><h2 id="falt-h">Free alternatives with no paid key</h2>
  <p class="tool-note">${needsPaidService(tool.facts) ? `${esc(tool.name)} needs a paid service to be useful.` : `${esc(tool.name)}'s free part ${tool.facts.cardRequired === 'yes' ? 'needs a card' : 'may need a card: its docs don\'t say'}.`} These do the same job with no card and no paid key, going by their checked facts:</p>
  <ul class="alt-list">${freeAlts.map(a => `<li><a class="alt" href="/tool/${esc(a.tool.slug)}/">${logo(a.tool, 40)}<span><b>${esc(a.tool.name)}</b><span class="alt-d">${esc(a.reasons.join(' · '))}</span></span></a></li>`).join('')}</ul>
</section>
` : ''}${alts.length ? `<section class="alts" aria-labelledby="alt-h"><h2 id="alt-h">Alternatives</h2>
  <ul class="alt-list">${alts.map(altCard).join('')}</ul>
  ${compares.length ? `<p class="tool-note">Side by side: ${compares.map(c => `<a href="${compareHref(c)}">${esc(c.name)}</a>`).join(' · ')}</p>` : ''}
  ${bestListing(tool).length ? `<p class="tool-note">Also in: ${bestListing(tool).map(p => `<a href="${bestHref(p)}">${esc(p.h1.replace(/<[^>]+>/g, ''))}</a>`).join(' · ')}</p>` : ''}
  ${alternativesListing(tool).length ?`<p class="tool-note">Listed in: ${alternativesListing(tool).map(a => `<a href="${alternativeHref(a)}">Free alternatives to ${esc(a.paid)}</a>`).join(' · ')}</p>` : ''}
</section>
` : ''}<p class="back"><a href="/tools/?for=${esc(tool.category)}">← All ${esc(category)} tools</a></p>
<script type="module" src="${asset('workspace-button.js')}"></script>`;

  const card = toolCardImage(tool);   // the tool's own share card while it is up to date (lib/og-cards.js), else the site's image
  return layout({ title: toolTitle(tool), description: toolDescription(tool), path: `/tool/${tool.slug}/`, body, jsonLd: [toolJsonLd(tool), toolFaqJsonLd(tool), toolSoftwareJsonLd(tool)],
    ...(card ? { image: card, imageAlt: `Is ${tool.name} free? ${tool.description}` } : {}) });
}

// JSON-LD for the breadcrumb shown at the top of the page (Launch List / audience / tool). No SoftwareApplication markup: Google's
// rich result for it requires a price and a rating or review, and OpenOrbia has no ratings to state (docs/seo/SEO_AUDIT.md).
// Questions people ask about a tool, answered only from its checked Free facts, word for word as the page shows them (added
// 2026-12-01: the website review asked for FAQ schema that AI assistants and search can quote). A fact we could not confirm is
// left out rather than answered.
const PAID_ANSWER = { none: 'No.', optional: 'No, a paid service is optional.', required: 'Yes.' };
const sentence = s => (/[.!?]$/.test(s) ? s : `${s}.`);
export function toolFaq(tool) {
  const f = tool.facts || {}, n = tool.name, out = [];
  if (f.freeTier) out.push([`Is ${n} free?`, `${sentence(f.freeTier)}${f.catch ? ` The catch: ${sentence(f.catch)}` : ''}`]);
  if (f.cardRequired === 'no') out.push([`Does ${n} need a credit card?`, 'No. Its official docs say no card is needed for the free part.']);
  if (f.cardRequired === 'yes') out.push([`Does ${n} need a credit card?`, 'Yes, according to its official docs.']);
  if (f.paidDeps?.what && PAID_ANSWER[f.paidDeps.level]) {
    // "None" / "None (AI help is optional…)" reads as the answer itself: "No." / "No (AI help is optional…)."
    const w = String(f.paidDeps.what);
    out.push([`Does ${n} need a paid service?`, f.paidDeps.level === 'none' && w.toLowerCase().startsWith('none') ? sentence(`No${w.slice(4)}`) : `${PAID_ANSWER[f.paidDeps.level]} ${sentence(w)}`]);
  }
  if (f.dataLocation) out.push([`Where does my data go with ${n}?`, sentence(f.dataLocation)]);
  return out;
}

export function toolJsonLd(tool) {
  const site = 'https://www.openorbia.com';
  const faq = toolFaq(tool);
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'All tools', item: `${site}/tools/` },
      { '@type': 'ListItem', position: 2, name: categoryName(tool.category), item: `${site}/tools/?for=${tool.category}` },
      { '@type': 'ListItem', position: 3, name: tool.name, item: `${site}/tool/${tool.slug}/` },
    ],
    // a second graph node would change the shape other code reads, so the FAQ rides along as its own JSON-LD block in renderTool
  };
}

export const toolFaqJsonLd = tool => {
  const faq = toolFaq(tool);
  return faq.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } : null;
};

// What the tool is, for search and AI engines: name, one-line description, the official links and the license. No price or rating,
// because the listing makes no such claim for them to check (the free tier and its catch are written out on the page).
export function toolSoftwareJsonLd(tool) {
  const https = u => (typeof u === 'string' && /^https:\/\/[^\s"<>]+$/.test(u) ? u : null);
  const repoUrl = typeof tool.repo === 'string' && /^[\w.-]+\/[\w.-]+$/.test(tool.repo) ? `https://github.com/${tool.repo}` : null;
  const app = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: tool.name,
    description: tool.description,
    url: `https://www.openorbia.com/tool/${tool.slug}/`,
    sameAs: [https(tool.website), repoUrl].filter(Boolean),
  };
  if (typeof tool.license === 'string' && /^[A-Za-z0-9.+-]{1,40}$/.test(tool.license)) app.license = `https://spdx.org/licenses/${tool.license}`;
  return app;
}

const HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'public, max-age=300',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

export function renderToolNotFound() {
  return layout({
    title: 'Tool not found | OpenOrbia', description: 'This tool is not listed on OpenOrbia.', path: '/tools/', noindex: true,
    body: '<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That tool <em>is not here</em>.</h1>\n<p>The link may be wrong, or the tool is not on the list. <a href="/tools/">Browse all tools</a>.</p></section>',
  });
}

export async function toolResponse({ params, env = {} }) {
  const slug = String(params?.slug ?? '').replace(/\/+$/, '');
  const tool = toolBySlug(slug);
  if (!tool) { const moved = removedToolRedirect(slug); if (moved) return moved; }
  return tool
    ? new Response(renderTool(tool, { verified: await isVerified(env && env.DB, tool.slug) }), { status: 200, headers: HEADERS })
    : new Response(renderToolNotFound(), { status: 404, headers: { ...HEADERS, 'cache-control': 'no-store' } });
}
