// The one tool card, used on /tools/, the category pages and the collection pages (lib/tools-page.js, categories.js, collections.js), so a tool looks
// the same everywhere it is listed: its pricing status, what the maker sells, card and local-AI tags, the Verified Free badge, how long ago
// its docs were checked, and the links.

import { esc, categoryName } from './html.js';
import { logo } from './pages.js';
import { isWebOnly, repoLabel } from '../public/assets/tools.js';
import { formatChecked, accessTypeTag, pricingTag } from '../public/assets/facts.js';
import { verifiedFree, VERIFIED_PATH, MAX_AGE_DAYS } from './verified-free.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// How fresh a docs check is, in words, and its colour: fresh (a month or less), aging (up to 3 months), due (older: due for a recheck,
// and no longer Verified Free). Whole days, counted from the check date at noon UTC to the moment the page is made.
export function checkedAgo(date, now = Date.now()) {
  if (!ISO.test(date || '')) return null;
  // Calendar days in UTC: checked on the 13th reads "yesterday" all through the 14th, whatever the hour
  if (!Number.isFinite(now)) now = Date.now();   // e.g. called as tools.map(toolCard), where the third argument is the array
  const today = new Date(now).toISOString().slice(0, 10);
  const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(date)) / 864e5));
  const words = days === 0 ? 'today' : days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : days < 60 ? `${Math.round(days / 7)} weeks ago` : `${Math.round(days / 30.4)} months ago`;
  return { days, words, level: days <= 31 ? 'fresh' : days <= MAX_AGE_DAYS ? 'aging' : 'due' };
}

// "Claim listing": an email to launch@ with the tool and where it lives (its website for a closed-source web: tool, else its GitHub)
export function claimHref(t) {
  const where = isWebOnly(t.repo) ? (t.website || repoLabel(t.repo)) : t.github;
  return 'mailto:launch@openorbia.com?subject=' + encodeURIComponent('Claim listing: ' + t.name)
    + '&body=' + encodeURIComponent(`Hi OpenOrbia, I maintain ${t.name} (${where}) and would like to claim the listing.`);
}

// `why` (optional): the reasons a described search picked this tool (lib/understand.js), shown under the description
// now: when the page is made, for the "checked N days ago" label and the Verified Free badge (which expires 3 months after a check)
export function toolCard(t, why = [], now = Date.now()) {
  if (!Array.isArray(why)) why = [];
  if (!Number.isFinite(now)) now = Date.now();   // safe when called as tools.map(toolCard) (index, array)
  const f = t.facts || {}, checked = formatChecked(f.lastChecked), out = t.github || t.website;
  const ago = checkedAgo(f.lastChecked, now);
  const verified = verifiedFree(t, now).ok;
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
    ${verified ? `<p class="tp-vf"><a href="${VERIFIED_PATH}" title="Meets the OpenOrbia Verified Free standard: no card, no paid service required, the catch disclosed, checked in the last 3 months"><span aria-hidden="true">✓</span> Verified Free</a></p>` : ''}
    <p class="tp-desc">${esc(t.description)}</p>
    ${why.length ? `<p class="tp-why"><b>Why it fits:</b> ${why.map(esc).join(' · ')}</p>` : ''}
    <p class="tp-tags">${tags}</p>
    ${checked && ago ? `<p class="tp-chk tp-chk-${ago.level}"><span class="tp-dot" aria-hidden="true"></span> Docs checked <time datetime="${esc(f.lastChecked)}" title="${esc(checked)}">${esc(ago.words)}</time><span class="sr-only"> (${esc(checked)})</span>${ago.level === 'due' ? ', due for a recheck' : ''}</p>` : checked ? `<p class="tp-chk"><span aria-hidden="true">✓</span> Docs checked ${esc(checked)}</p>` : ''}
    <p class="tp-foot">${out ? `<a href="${esc(out)}" data-tool="${esc(t.slug)}" target="_blank" rel="noopener">${t.github ? 'View on GitHub' : 'Visit website'} ↗</a>` : ''}<a class="cmp" href="/compare/?tools=${esc(t.slug)}">Compare</a>${t.founder ? '' : `<a class="claim" href="${esc(claimHref(t))}">Claim listing</a>`}</p>
  </li>`;
}
