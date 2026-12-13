// The one tool card, used on /tools/, the category pages and the collection pages (lib/tools-page.js, categories.js, collections.js), so a tool looks
// the same everywhere it is listed: its pricing status, what the maker sells, card and local-AI tags, the docs-checked date, and the links.

import { esc, categoryName } from './html.js';
import { logo } from './pages.js';
import { isWebOnly, repoLabel } from '../public/assets/tools.js';
import { formatChecked, accessTypeTag, pricingTag } from '../public/assets/facts.js';

// "Claim listing": an email to launch@ with the tool and where it lives (its website for a closed-source web: tool, else its GitHub)
export function claimHref(t) {
  const where = isWebOnly(t.repo) ? (t.website || repoLabel(t.repo)) : t.github;
  return 'mailto:launch@openorbia.com?subject=' + encodeURIComponent('Claim listing: ' + t.name)
    + '&body=' + encodeURIComponent(`Hi OpenOrbia, I maintain ${t.name} (${where}) and would like to claim the listing.`);
}

// `why` (optional): the reasons a described search picked this tool (lib/understand.js), shown under the description
export function toolCard(t, why = []) {
  const f = t.facts || {}, checked = formatChecked(f.lastChecked), out = t.github || t.website;
  const tags = [
    pricingTag(f),   // one pricing status: Free to use, Free with optional paid features, Needs a paid service, or Pricing not confirmed
    accessTypeTag(f),   // what the maker sells: Free, Free plan + paid tiers, Open source + paid plans, or Not confirmed
    f.cardRequired === 'no' ? '<span class="tg">No card</span>' : '',
    t.localAI ? '<span class="tg loc">Works with local AI</span>' : '',
    t.badge === 'os' ? '<span class="tg os">Open source</span>' : '',
    t.founder ? "<span class=\"tg fnd\">Built by Khaja Syed, OpenOrbia's founder</span>" : '',   // the disclosure, wherever the tool appears
  ].join('');
  return `<li class="tp-card">
    <a class="tp-go" href="/tool/${esc(t.slug)}/" aria-label="${esc(t.name)}: see the tool page"><span aria-hidden="true">↗</span></a>
    <div class="tp-top">${logo(t, 44)}<div><h2><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a></h2><p class="tp-for">${esc(categoryName(t.category))}</p></div></div>
    <p class="tp-desc">${esc(t.description)}</p>
    ${why.length ? `<p class="tp-why"><b>Why it fits:</b> ${why.map(esc).join(' · ')}</p>` : ''}
    <p class="tp-tags">${tags}</p>
    ${checked ? `<p class="tp-chk"><span aria-hidden="true">✓</span> Docs checked ${esc(checked)}</p>` : ''}
    <p class="tp-foot">${out ? `<a href="${esc(out)}" data-tool="${esc(t.slug)}" target="_blank" rel="noopener">${t.github ? 'View on GitHub' : 'Visit website'} ↗</a>` : ''}<a class="cmp" href="/compare/?tools=${esc(t.slug)}">Compare</a>${t.founder ? '' : `<a class="claim" href="${esc(claimHref(t))}">Claim listing</a>`}</p>
  </li>`;
}
