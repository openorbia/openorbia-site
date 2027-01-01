// Server-rendered launch pages (/launch/<slug>/ and /launches/) and the JSON for the homepage section.
// The render* functions are pure (data in, HTML out); the *Response functions read D1 and wrap them.

import { fallbackCurrentWeek, fallbackWeek, fallbackLaunch } from './launch-fallback.js';
import { esc, paragraphs, initial, number, categoryName, isOpenLicense, videoEmbed, CATEGORY_COLORS, longNameClass } from './html.js';
import { layout, MARK } from './layout.js';
import { SLUG_RE, assetUrl, httpsUrl } from './launch-data.js';
import { launchOpensAt, launchClosesAt, dayLabel, dayLabelLong, comingLabel, lineupAnnouncedAt, weekdayLabel } from './time.js';
import { FIRST_LAUNCH_WEEK } from './site.js';
import { opensText, closesPhrase } from './voting-window.js';
import { factRows, formatChecked, isTested, paidSummary, needsPaidService, NEEDS_PAID_LABEL, freeTag } from '../public/assets/facts.js';
import { getLaunch, listWeek, currentWeek, weekInfo } from './launches.js';
import { votedSlugs } from './vote.js';
import { countShare, visitSource } from './share-tracking.js';
import { launchCanonicalPath } from './launch-canonical.js';
import { profilePath, hasProfile } from './maker-handle.js';
import { rankInfo, rankText, rankAria } from './results.js';

// A launch page's title and description, sized for search results: the title stays within about 60 characters (the tagline is cut
// at a word, never mid-word), and the description says what the tool is and where it launches, not only the tagline
export const TITLE_MAX = 60;
// Changed 2026-12-01 (outside review: most launch titles lost the brand and ended in "…"): every title is "Name: tagline | OpenOrbia",
// with the tagline shortened at a word (no "…") when it would not fit, and "Name | OpenOrbia" when there is no room for any of it.
const BRAND = ' | OpenOrbia';
export function launchTitle(l) {
  const full = `${l.name}: ${l.tagline}${BRAND}`;
  if (full.length <= TITLE_MAX) return full;
  const room = TITLE_MAX - l.name.length - 2 - BRAND.length;
  const cut = room > 0 ? String(l.tagline).slice(0, room + 1).replace(/\s+\S*$/, '').replace(/[\s,.;:–-]+$/, '').replace(/(\s+(?:a|an|the|for|with|to|of|and|or|in|on|by|via|your|from|before|after|when|while|that|it|its|is|are|into|than|at|as|so|without))+$/i, '') : '';
  if (cut && cut.length <= room) return `${l.name}: ${cut}${BRAND}`;
  return `${l.name}${BRAND}`.length <= TITLE_MAX ? `${l.name}${BRAND}` : l.name;
}
export function launchDescription(l) {
  const tag = String(l.tagline).trim().replace(/[.!]?$/, '.');
  const cat = categoryName(l.category).toLowerCase();
  // Longest first, so a long tagline still gets context instead of a bare 60-character line (Ahrefs: meta description too short).
  const tails = [
    ` A free AI tool for ${cat}, from OpenOrbia Launch Week ${l.launch_week}${l.license ? ` (${l.license})` : ''}.`,
    ` A free AI tool for ${cat}, from OpenOrbia Launch Week ${l.launch_week}.`,
    ` A free AI tool from OpenOrbia Launch Week ${l.launch_week}.`,
    ' Free, on OpenOrbia.',
  ];
  for (const more of tails) { const out = `${l.name}: ${tag}${more}`; if (out.length <= 160) return out; }
  return `${l.name}: ${tag}`.slice(0, 160);
}
import { COMMUNITY, COMMUNITY_OPEN } from './footer.js';

const SITE = 'https://www.openorbia.com';

// ---- small pieces ----

// Small logos (cards, list rows, featured tiles: 64px and under) load lazily, so a page with dozens of them fetches only the ones near the
// screen; the large logo on a tool's own page (84px) is at the top and loads at once.
// Lists show logos at 44-64 px, so they load the 128 px copy (public/launches/<slug>/logo-thumb.webp, made by
// scripts/make-logo-thumbs.py, checked by a test) instead of the full 512 px logo. SVG logos are small already.
export const thumbUrl = src => (typeof src === 'string' ? src.replace(/^(\/launches\/[a-z0-9-]+\/)logo\.(?:png|jpe?g|webp)$/, '$1logo-thumb.webp') : src);

// The week's launches in orbit around the OpenOrbia mark, beside the clock (CSS only: two rings turn, each logo counter-turns to stay
// upright; with reduced motion they stand still). Decorative: the same launches are listed, with names, right below.
export function orbitHtml(launches, max = 14) {
  const list = launches.slice(0, max);
  if (list.length < 3) return '';
  const inner = list.slice(0, Math.min(6, Math.ceil(list.length / 2.3))), outer = list.slice(inner.length);
  const ring = (items, cls) => items.length ? `<div class="orbit-ring ${cls}">${items.map((l, i) => `<span class="orbit-dot" style="--a:${Math.round((360 / items.length) * i)}deg">${logo(l, 40)}</span>`).join('')}</div>` : '';
  return `<div class="orbit" aria-hidden="true"><div class="orbit-core">${MARK.replace('width="96" height="96"', 'width="56" height="56"').replace(/\bm0([GPRS])\b/g, 'm1$1')}</div>${ring(inner, 'r1')}${ring(outer, 'r2')}</div>`;
}

export function logo(launch, size = 56) {
  // a Launch List tool carries `logo` (a path from public/assets/logos.js); a launch from the database carries `logo_url`
  const src = (typeof launch.logo === 'string' && /^\/logos\/[a-z0-9-]+\.(?:png|jpg|webp)$/.test(launch.logo) && launch.logo)
    || (launch.logo_url && (size <= 64 ? thumbUrl(assetUrl(launch.logo_url, launch.slug)) : assetUrl(launch.logo_url, launch.slug)));
  if (src) return `<img class="logo" src="${esc(src)}" alt="" width="${size}" height="${size}" style="--s:${size}px"${size <= 64 ? ' loading="lazy"' : ''} decoding="async">`;
  const [a, b] = CATEGORY_COLORS[launch.category] || CATEGORY_COLORS.biz;
  return `<span class="logo logo-initial" aria-hidden="true" style="--s:${size}px;background:linear-gradient(135deg,${a},${b})">${esc(initial(launch.name))}</span>`;
}

// category: false on tool pages, whose breadcrumb and At a glance already name it (2026-12-27 declutter)
export function chips(launch, { category = true } = {}) {
  return freeTag(launch.facts) + (category ? `<span class="tg cat">${esc(categoryName(launch.category))}</span>` : '') +
    `<span class="tg ${isOpenLicense(launch.license) ? 'os' : 'fsh'}">${esc(launch.license)}</span>`;
}

// "Free facts": a compact box of what is free, the catch and where your data goes. Missing fields are simply not shown, and
// with none of them there is no box at all.
// skip: rows another box on the same page already shows (a tool page's Quick facts has card, data and setup); date: false when the
// page shows the checked date elsewhere. The box always says what was skipped nowhere: the values are the same factRows.
export function factsBox(facts, { skip = [], date = true } = {}) {
  const rows = factRows(facts).filter(r => !skip.includes(r.key));
  if (!rows.length) return '';
  const checked = date ? formatChecked(facts.lastChecked) : '';
  return `<section class="ffacts" aria-labelledby="ff-h"><h2 id="ff-h">Free facts</h2>
  <dl>${rows.map(r => `<div class="ff-${esc(r.key)}"><dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd></div>`).join('')}</dl>
  ${checked ? `<p class="ff-checked">Free facts checked ${esc(checked)}</p>` : ''}</section>`;
}

// The Free facts box of a launch page: the same rows as a tool page, always all six, so a missing fact reads "Not confirmed yet"
// instead of quietly disappearing. Nothing is ever filled in that the launch's facts don't say. A launch with no facts at all
// says they are being checked rather than showing a box of "Not confirmed yet".
export const NOT_CONFIRMED_YET = 'Not confirmed yet';
const LAUNCH_FACT_LABELS = [['freeTier', 'Free tier'], ['cardRequired', 'Card required'], ['setup', 'Setup'], ['dataLocation', 'Your data'], ['paidDeps', 'Paid service'], ['catch', 'The catch']];
export function launchFactsBox(facts) {
  const f = facts && typeof facts === 'object' ? facts : {};
  const known = Object.fromEntries(factRows(f).map(r => [r.key, r.value]));
  if (f.cardRequired === 'unknown') delete known.cardRequired;   // "we could not confirm it" reads the same as not known yet
  const paid = paidSummary(f);
  if (paid) known.paidDeps = paid;
  const checked = formatChecked(f.lastChecked);
  if (!Object.keys(known).length) {
    return `<section class="ffacts ffacts-pending" aria-labelledby="ff-h"><h2 id="ff-h">Free facts</h2>
  <p class="ff-pending">Free facts are being checked.</p></section>`;
  }
  const rows = LAUNCH_FACT_LABELS.map(([key, label]) => {
    const value = known[key];
    return `<div class="ff-${key}${value ? '' : ' ff-unknown'}"><dt>${label}</dt><dd>${esc(value || NOT_CONFIRMED_YET)}</dd></div>`;
  }).join('');
  return `<section class="ffacts" aria-labelledby="ff-h"><h2 id="ff-h">Free facts</h2>
  <dl>${rows}</dl>
  ${checked ? `<p class="ff-checked">Free facts checked ${esc(checked)}</p>` : ''}</section>`;
}

// One line about whether a launch runs free, for the leaderboard and the homepage. Only from checked facts (a lastChecked date)
// that say what a paid service is needed for: "Runs free · Desktop app", "Runs free", or "Needs paid service"; otherwise nothing.
export function freeSignal(facts) {
  const f = facts && typeof facts === 'object' ? facts : {};
  if (!formatChecked(f.lastChecked) || !f.paidDeps || !['none', 'optional', 'required'].includes(f.paidDeps.level)) return '';
  if (needsPaidService(f)) return NEEDS_PAID_LABEL;
  return typeof f.setup === 'string' && f.setup ? `Runs free · ${f.setup}` : 'Runs free';
}

// Shown only when the entry says testedBy: "OpenOrbia". It sits with the title, apart from the upvote button on purpose.
const testedBadge = facts => (isTested(facts) ? '<p class="tested"><span aria-hidden="true">✓</span> Tested by OpenOrbia</p>' : '');

// A live clock to `at` (ms). public/assets/launch.js ticks it and reloads the page at zero, so the page then shows the next state
// (voting open, or the final results).
function countdown(at, now, label = 'Time until voting opens') {
  if (Number.isNaN(at)) return '';
  const s = Math.max(0, Math.floor((at - now) / 1000));
  const pad = n => String(n).padStart(2, '0');
  return `<div class="countdown" data-countdown="${new Date(at).toISOString()}" data-now="${now}" data-on-zero="reload" role="timer" aria-label="${esc(label)}">` +
    `<div><b data-unit="d">${Math.floor(s / 86400)}</b><span>days</span></div>` +
    `<div><b data-unit="h">${pad(Math.floor((s % 86400) / 3600))}</b><span>hours</span></div>` +
    `<div><b data-unit="m">${pad(Math.floor((s % 3600) / 60))}</b><span>min</span></div>` +
    `<div><b data-unit="s">${pad(s % 60)}</b><span>sec</span></div></div>`;
}

// The upvote button. States: closed (voting not open yet), ready, voted. public/assets/launch.js does the posting.
function voteButton(launch, { open, ended = false, voted, opensLabel, large = false, paused = false }) {
  const state = paused ? 'paused' : !open ? 'closed' : ended ? 'ended' : voted ? 'voted' : 'ready';
  const text = state === 'paused' ? '–' : state === 'closed' ? 'Soon' : number(launch.votes);
  const sr = state === 'paused' ? `Upvotes for ${launch.name} are paused for a few hours`
    : state === 'closed' ? `Voting for ${launch.name} opens ${opensLabel}`
    : state === 'ended' ? `Voting for ${launch.name} is closed. Final result: ${number(launch.votes)} upvotes${voted ? ', you upvoted' : ''}`
      : `Upvote ${launch.name}. ${number(launch.votes)} upvotes${voted ? ', you have upvoted' : ''}`;
  return `<button class="vote${large ? ' vote-lg' : ''}" type="button" data-slug="${esc(launch.slug)}" data-state="${state}" ` +
    `aria-pressed="${voted ? 'true' : 'false'}"${open && !ended && !paused ? '' : ' disabled'}>` +
    `<span class="arrow" aria-hidden="true">▲</span><span class="n" data-count>${text}</span><span class="sr" data-sr>${esc(sr)}</span></button>`;
}

// ---- /launch/<slug>/ ----

// The logo on a launch page sits in a small orbit, drawn in CSS only like the "Stuck?" card (lib/stuck-help.js): a tilted ring and
// a gold moon. Before voting opens it waits "on the launch pad" (a slow, dim orbit and a glowing pad); when the week is live it lifts
// off once as the page loads (a short rise, two shock waves and a star burst), then keeps orbiting with a slow signal pulse; after
// the week it rests. Decoration only (aria-hidden); with motion turned down nothing moves (public/assets/launch.css "Liftoff").
export function liftoff(launch, phase) {
  const stars = phase === 'live'
    ? [0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => `<i class="lift-star${i % 3 === 1 ? ' lift-gold' : i % 3 === 2 ? ' lift-cyan' : ''}" style="--a:${a}deg"></i>`).join('')
    : '';
  const extra = phase === 'live' ? `<i class="lift-wave"></i><i class="lift-wave lift-wave2"></i>${stars}` : phase === 'soon' ? '<i class="lift-pad"></i>' : '';
  return `<div class="lift lift-${phase}"><span class="lift-fx" aria-hidden="true"><i class="lift-glow"></i><i class="lift-ring"></i>${extra}</span>` +
    `${logo(launch, 84)}<span class="lift-fx lift-top" aria-hidden="true"><span class="lift-clip"><i class="lift-ring"></i></span><i class="lift-moon"></i></span></div>`;
}

// Shown when the database can't be read and the page comes from the bundled launches (lib/launch-fallback.js)
export const PAUSED_NOTE = 'Upvote counts and voting are paused for a few hours. Every upvote already given is saved, and voting comes back on its own.';
const pausedNote = paused => (paused ? `<p class="vote-note center paused-note" role="status">${esc(PAUSED_NOTE)}</p>` : '');

// The launch's place in its week, once voting is open and it has at least one upvote: "#3 of 25 in Launch Week 1" while voting
// runs, "Finished #3 of 25 in Launch Week 1" after; "tied #3" when another launch has the same upvotes. `rank` uses the same
// tie rule as the leaderboard (lib/results.js rankInfo).
export function rankBadge(launch, { rank, total, open, ended, tied = false }) {
  if (!open || !Number.isInteger(rank) || !Number.isInteger(total) || !(launch.votes > 0)) return '';
  const place = `${tied ? 'tied ' : ''}#${rank}`;
  return `<p class="rank-badge"><span aria-hidden="true">🏆</span> ${ended ? `Finished ${place}` : place.charAt(0).toUpperCase() + place.slice(1)} of ${total} in community votes, Launch Week ${esc(launch.launch_week)}</p>`;
}

export function renderLaunch({ launch, now, voted = false, rank, total, tied = false, paused = false }) {
  const opensAt = launchOpensAt(launch.launch_date);
  const open = now >= opensAt;
  const ended = open && now >= launchClosesAt(launch.launch_date);   // the week is over: final results
  const opensLabel = Number.isNaN(opensAt) ? 'soon' : dayLabel(opensAt);

  const links = [];
  const site = launch.website_url && httpsUrl(launch.website_url);
  const repo = launch.repo_url && httpsUrl(launch.repo_url);
  // The tool's own link, next to the vote button (2026-12-27: people voted far more often than they followed a link). data-tool lets
  // public/assets/click-beacon.js count the follow (lib/click.js accepts launch slugs as well as Launch List tools). The website is the
  // "Try" button when there is one; otherwise the repository is, and the row below keeps whichever link isn't up there.
  const tryHref = site || repo;
  const tryButton = tryHref ? `<a class="btn pri try-btn" href="${esc(tryHref)}" data-tool="${esc(launch.slug)}" target="_blank" rel="noopener">Try ${esc(launch.name)} ↗</a>` : '';
  if (site && repo) links.push(`<a class="btn ghost" href="${esc(repo)}" data-tool="${esc(launch.slug)}" target="_blank" rel="noopener">${new URL(repo).hostname === 'github.com' ? 'View on GitHub' : 'Source code'} ↗</a>`);

  // Up to 5 screenshots from public/launches/<slug>/ (launch:check asks for 3 to 5). Shown in a 16:10 frame, so width/height
  // give the browser that shape before the image loads; each a link to the full image, named for screen readers. The first one is
  // usually the page's largest image (its LCP element in Web Analytics), so it loads right away with high priority; lazy-loading
  // it held real visits' LCP at 4 to 16 seconds. The rest stay lazy.
  const shots = launch.screenshots.map(s => ({ src: s && assetUrl(s.src, launch.slug), alt: s && s.alt })).filter(s => s.src).slice(0, 5);
  const gallery = shots.length
    ? `<section class="shots" aria-labelledby="shots-h"><h2 id="shots-h" class="sr">Screenshots</h2><ul>${shots.map((s, i) =>
      `<li><a href="${esc(s.src)}" target="_blank" rel="noopener"><img src="${esc(s.src)}" alt="${esc(s.alt || `${launch.name} screenshot`)}" width="1280" height="800" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"><span class="sr"> (screenshot ${i + 1} of ${shots.length}, opens full size in a new tab)</span></a></li>`).join('')}</ul></section>`
    : '';

  const v = videoEmbed(launch.video_url && assetUrl(launch.video_url, launch.slug));
  const video = !v ? '' : v.kind === 'iframe'
    ? `<section class="video" aria-label="Video"><div class="frame"><iframe src="${esc(v.src)}" title="${esc(launch.name)} video" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation"></iframe></div></section>`
    : v.kind === 'file'
      ? `<section class="video" aria-label="Video"><div class="frame"><video src="${esc(v.src)}" controls preload="none" playsinline></video></div></section>`
      : `<section class="video"><a class="btn ghost" href="${esc(v.href)}" target="_blank" rel="noopener">Watch the video ↗</a></section>`;

  const makerLinks = launch.maker_links.map(l => ({ label: l && l.label, url: l && httpsUrl(l.url) })).filter(l => l.label && l.url)
    .map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('');
  // Discussion: the maker's story as the first comment, then where to ask the maker a question (public, on GitHub)
  const story = !launch.maker_story && !COMMUNITY_OPEN ? '' : `<section class="comments" aria-labelledby="c-h"><h2 id="c-h">Discussion</h2>
  ${launch.maker_story ? `<article class="comment">
    <span class="avatar" aria-hidden="true">${esc(initial(launch.maker_name))}</span>
    <div class="comment-body">
      <header><b>${esc(launch.maker_name)}</b><span class="pill">Maker</span>${makerLinks ? `<span class="mlinks">${makerLinks}</span>` : ''}</header>
      ${paragraphs(launch.maker_story)}
    </div>
  </article>` : ''}
  ${COMMUNITY_OPEN ? `<p class="tool-note ask-maker">Questions for the maker? <a href="${COMMUNITY.qa}">Ask in Community</a></p>` : ''}</section>`;

  const first = shots[0] && /\.(png|jpe?g|webp)$/i.test(shots[0].src) ? (shots[0].src.startsWith('/') ? SITE + shots[0].src : shots[0].src) : undefined;
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/launches/">Launch Week ${esc(launch.launch_week)}</a><span aria-hidden="true">/</span><span>${esc(launch.name)}</span></nav>
<section class="lhero">
  <div class="lhero-main">
    ${liftoff(launch, ended ? 'done' : open ? 'live' : 'soon')}
    <div class="lhero-text">
      <p class="lift-kicker lift-k-${ended ? 'done' : open ? 'live' : 'soon'}"><i aria-hidden="true"></i>${ended ? 'Landed · final results' : open ? `Lifted off · Launch Week ${esc(launch.launch_week)} is live` : 'On the launch pad'}</p>
      <div class="chips">${chips(launch)}</div>
      <h1${longNameClass(launch.name)}>${esc(launch.name)}</h1>
      <p class="tagline">${esc(launch.tagline)}</p>
      ${testedBadge(launch.facts)}
      ${rankBadge(launch, { rank, total, open, ended, tied })}
    </div>
  </div>
  <div class="lhero-vote">
    ${voteButton(launch, { open, ended, voted, opensLabel, large: true, paused: paused && open })}
    ${tryButton}
    ${pausedNote(paused && open && !ended)}
    <p class="vote-note" id="vote-status" role="status" aria-live="polite">${ended ? 'Final results.' : open ? (voted ? 'You upvoted this launch.' : 'Upvote if you would use it.') : `Voting opens ${esc(opensLabel)} at ${esc(opensText(launch.launch_date))}.`}</p>
    ${ended ? `<p class="vote-note vote-closes"><a href="/launches/week-${esc(launch.launch_week)}/results/">See the final ranks</a></p>` : open ? `<p class="vote-note vote-closes">Voting closes ${esc(closesPhrase(launch.launch_date))}</p>` : ''}
    <p class="vote-note vote-how"><a href="/how-voting-works/">How voting works</a></p>
    <p class="vote-note vote-kit"><a href="/launch/${esc(launch.slug)}/kit/">For the maker: get your badge</a></p>
  </div>
</section>
${links.length ? `<div class="actions">${links.join('')}</div>` : ''}
${video}
${gallery}
${launchFactsBox(launch.facts)}
<section class="about" aria-labelledby="a-h"><h2 id="a-h">About ${esc(launch.name)}</h2>${paragraphs(launch.description)}
  <dl class="facts">
    <div><dt>License</dt><dd>${esc(launch.license)}</dd></div>
    <div><dt>Category</dt><dd>${esc(categoryName(launch.category))}</dd></div>
    <div><dt>${open ? 'Launched' : 'Launches'}</dt><dd>${esc(opensLabel)}, Launch Week ${esc(launch.launch_week)}</dd></div>
  </dl>
</section>
${story}
${hasProfile(launch.maker_name, now) ? `<p class="tool-note mp-more">Made by ${esc(launch.maker_name)}. <a href="${profilePath(launch.maker_name)}">See their maker profile →</a></p>` : ''}
<p class="back"><a href="/launches/">← All launches this week</a></p>`;

  return layout({
    title: launchTitle(launch),
    description: launchDescription(launch),
    path: `/launch/${launch.slug}/`,
    canonical: launchCanonicalPath(launch, now),
    image: first,
    body,
    jsonLd: launchJsonLd(launch, site, repo),
    // not indexed before its week's lineup is announced (the Wednesday before launch day), the same moment lib/seo.js lists it in
    // the sitemap (SEO audit 2026-12-28: 107 pages of Weeks 7 to 12 were indexable but not in the sitemap)
    noindex: !(now >= lineupAnnouncedAt(launch.launch_date)),
  });
}

// Structured data for a launch page: where it sits (Launches, then this tool) and what it is. Only facts the page already shows;
// no price or rating, because the page makes no such claim for search engines to check.
export function launchJsonLd(launch, site, repo) {
  const origin = 'https://www.openorbia.com';
  const url = `${origin}/launch/${launch.slug}/`;
  const maker = launch.maker_name ? { '@type': 'Organization', name: launch.maker_name } : null;
  const makerLink = Array.isArray(launch.maker_links) && launch.maker_links.map(l => l && httpsUrl(l.url)).find(Boolean);
  if (maker && makerLink) maker.url = makerLink;
  const app = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: launch.name,
    description: launch.tagline,
    url,
    sameAs: [site, repo].filter(Boolean),
  };
  if (launch.license && /^[A-Za-z0-9.+-]{1,40}$/.test(launch.license)) app.license = `https://spdx.org/licenses/${launch.license}`;
  if (maker) app.author = maker;
  return [{
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Launches', item: `${origin}/launches/` },
      { '@type': 'ListItem', position: 2, name: launch.name, item: url },
    ],
  }, app];
}

// ---- /launches/ ----

// While no launch is scheduled yet: the Launch Week intro (title, countdown, how it works, makers confirmed, two buttons)
function renderLaunchWeekIntro(now) {
  const { week } = FIRST_LAUNCH_WEEK;
  const opensAt = launchOpensAt(FIRST_LAUNCH_WEEK.date);
  const open = now >= opensAt;
  const sub = Number.isNaN(opensAt) ? `Coming soon. Voting opens at ${opensText()}.`
    : open ? `Launch Week ${week} is open. The first launches are being added, so check back soon.`
      : `Coming ${dayLabelLong(opensAt)}. Voting opens ${opensText()}.`;
  const clock = open || Number.isNaN(opensAt) ? '' : `<p class="lw-clock-label">Voting opens in</p>${countdown(opensAt, now)}`;
  const steps = ['Makers launch free AI tools', 'The community upvotes', "The week's top tools get featured"];
  const body = `<div class="lw">
  <div class="lw-top">
    <section class="lw-intro" aria-labelledby="lw-h">
      <span class="badge"><i></i>${open ? 'Live now' : 'Coming soon'}</span>
      <h1 id="lw-h">Launch Week <em>${esc(week)}</em></h1>
      <p class="lw-sub">${esc(sub)}</p>
      ${now < lineupAnnouncedAt(FIRST_LAUNCH_WEEK.date) ? `<p class="lw-lineup">Lineup announced ${esc(weekdayLabel(lineupAnnouncedAt(FIRST_LAUNCH_WEEK.date)))}</p>` : ''}
      <div class="lw-actions"><a class="btn ghost" href="/tools/">Browse all tools</a><a class="btn pri" href="/#join">Launch your tool</a></div>
    </section>
    <aside class="lw-clock" aria-label="Countdown">
      ${clock}
    </aside>
  </div>
  <section class="lw-how" aria-labelledby="how-h">
    <h2 id="how-h">How it works</h2>
    <ol class="lw-steps">${steps.map((s, i) => `<li><span class="n">0${i + 1}</span><b>${esc(s)}</b></li>`).join('')}</ol>
  </section>
</div>`;
  return layout({
    title: `Launch Week ${week} | OpenOrbia`,
    description: `Launch Week ${week} on OpenOrbia: free AI tools (open source, or a real free plan with no trial and no card to sign up) launch, and the community upvotes them.`,
    path: '/launches/',
    body,
  });
}

// The podium over the leaderboard: the upvoted launches whose whole tie group fits inside places 1 to 3 (the same rule as the
// medal colours, lib/results.js rankInfo), in rank order; CSS stands 1st in the middle, 2nd on the left and 3rd on the right.
// A shared rank reads "=2" and shares its colour. launch.js rebuilds it the same way after an upvote changes the order.
// The heading says how many stand on it: with many launches tied for 2nd, only 1st does
export const podiumHeading = n => (n === 1 ? 'In the lead' : n === 2 ? 'Top two so far' : 'Top three so far');
export function podiumHtml(launches, info) {
  const top = launches.map((l, i) => ({ l, ...info[i] })).filter(({ l, podium }) => l.votes > 0 && podium).slice(0, 3);
  if (!top.length) return '';
  const steps = top.map(({ l, rank, tied }, i) => `<li class="pstep place-${i + 1} p-${rank}"><a class="pwho" href="/launch/${esc(l.slug)}/">${logo(l, 64)}<b>${esc(l.name)}</b><span class="pvotes">${number(l.votes)} upvote${l.votes === 1 ? '' : 's'}</span></a><span class="pblock" aria-hidden="true"><span class="pnum">${rankText({ rank, tied })}</span></span></li>`).join('');
  return `<section class="podium" aria-labelledby="podium-h"><h2 id="podium-h" class="podium-h">${podiumHeading(top.length)}</h2><ol class="podium-steps">${steps}</ol></section>`;
}

// Under the lineup, only when a launch on it shows "Needs paid service": why such a tool can launch at all (the audit of 2026-12-01
// asked). The rule is the one on /makers/: open source or a real free plan, and a tool that only works with a paid service is labeled.
export const PAID_LAUNCH_NOTE = '<p class="tool-note center">Every launch is open source or has a real free plan. A tool marked “Needs paid service” is free itself but only works with a paid service, such as a paid AI plan, so it can launch with that label. The Runs free filter on All tools leaves it out. <a href="/makers/">The launch rules</a></p>';

// Next week's lineup as plain links, once it is announced (the Wednesday before launch day, lib/time.js). The homepage draws it with
// JavaScript, so without this list the announced launch pages were linked from no HTML page at all, only from the sitemap (SEO
// review 2026-12-27: 31 orphan pages). Read from the bundled data file, the same one the database is loaded from: no database read.
export function nextLineup(week, now, launches = undefined) {
  if (!week || !Number.isFinite(week.week)) return [];
  const next = launches ? fallbackWeek(week.week + 1, launches) : fallbackWeek(week.week + 1);
  return next.length && now >= lineupAnnouncedAt(next[0].launch_date) && now < launchOpensAt(next[0].launch_date) ? next : [];
}
export function nextLineupHtml(lineup) {
  if (!lineup.length) return '';
  const opens = launchOpensAt(lineup[0].launch_date);
  return `<section class="next-lineup" aria-labelledby="next-lineup-h"><h2 id="next-lineup-h">Next week's lineup</h2>
<p class="tool-note center">${number(lineup.length)} free AI tool${lineup.length === 1 ? ' launches' : 's launch'} ${Number.isNaN(opens) ? 'next week' : `on ${esc(dayLabel(opens))}`}.</p>
<ul class="next-lineup-list">${lineup.map(l => `<li><a href="/launch/${esc(l.slug)}/"><b>${esc(l.name)}</b> <span>${esc(categoryName(l.category))}</span></a></li>`).join('')}</ul>
</section>`;
}

export function renderLeaderboard({ week, launches, now, voted = new Set(), paused: pausedIn = false, upcoming = [] }) {
  const paused = pausedIn && !!week && week.open;   // before voting opens there are no counts to miss
  // nothing seeded, or the lineup isn't announced yet (the Wednesday before launch day): the Launch Week intro
  if (!week || (!week.open && week.announced === false)) return renderLaunchWeekIntro(now);
  let body;
  {
    const { opensAt, closed = false } = week;
    // paused: no upvote counts to rank by (lib/launch-fallback.js), so the lineup is shown by name, like before voting opens
    const open = week.open && !paused;
    const opensLabel = Number.isNaN(opensAt) ? 'soon' : dayLabel(opensAt);
    const intro = paused
      ? `This week's ${launches.length} free AI tool${launches.length === 1 ? '' : 's'}, by name.`
      : closed
      ? 'Voting is closed. These are the final community votes: what people liked, not a quality score.'
      : open
      ? `Ranked by community upvotes: what people like, not a quality score. You get one upvote for each launch for the whole week. Voting closes ${esc(closesPhrase(week.launchDate))}.`
      : `${launches.length} free AI tool${launches.length === 1 ? ' launches' : 's launch'} on ${esc(opensLabel)}. Voting opens at ${esc(opensText(week.launchDate))}.`;
    // before launch day: the clock to opening; while voting runs: the clock to closing (Peerlist-style "Voting closes in")
    const closesAt = week.closesAt;
    const clock = paused ? ''
      : !open
      ? `<div class="soon-panel"><p class="coming">${esc(Number.isNaN(opensAt) ? 'Coming soon' : comingLabel(opensAt))}</p>${countdown(opensAt, now)}</div>`
      : !closed && Number.isFinite(closesAt)
        ? `<div class="soon-panel closes-panel"><p class="coming">Voting closes in</p>${countdown(closesAt, now, 'Time until voting closes')}</div>`
        : '';
    // ranked the way the results page ranks: equal upvotes share a rank (1, 1, 3); launches arrive sorted by votes, then name
    const ranks = rankInfo(launches);
    const rows = launches.map((l, i) => {
      const { rank, podium } = ranks[i];
      const top = open && l.votes > 0 && podium;   // medal colours only for a tie group that fits inside places 1 to 3
      const signal = freeSignal(l.facts);
      return `<li class="lrow${top ? ` top top-${rank}` : ''}">
  ${open ? `<span class="rank" aria-label="${rankAria(ranks[i])}">${rankText(ranks[i])}</span>` : ''}
  <a class="lrow-main" href="/launch/${esc(l.slug)}/">${logo(l, 56)}<span class="lrow-text"><b>${esc(l.name)}</b><span class="lrow-tag">${esc(l.tagline)}</span><span class="chips">${chips(l)}</span>${signal ? `<span class="free-signal${signal === NEEDS_PAID_LABEL ? ' paid' : ''}">${esc(signal)}</span>` : ''}</span></a>
  ${voteButton(l, { open, ended: closed, voted: voted.has(l.slug), opensLabel, paused })}
</li>`;
    }).join('\n');
    body = `<section class="lboard-hero"><span class="badge"><i></i>Launch Week ${esc(week.week)}${closed && !paused ? ' · Final results' : ''}</span><h1>This week's <em>launches</em></h1><p>${intro}</p>${open && !closed ? '<p class="cr-open"><button class="btn ghost" type="button" id="cr-btn" hidden>Open the control room</button></p>' : ''}${closed ? `<p><a class="btn ghost" href="/launches/week-${esc(week.week)}/results/">See the final ranks by audience</a></p>` : ''}</section>
${clock && !closed ? `<div class="lw-stage">${orbitHtml(launches)}${clock}</div>` : clock}
${pausedNote(paused && !week.closed)}<p class="vote-note center" id="vote-status" role="status" aria-live="polite"></p>
<p class="vote-note center vote-how"><a href="/how-voting-works/">How voting works</a></p>
${open && !closed ? podiumHtml(launches, ranks) : ''}
<ol class="lboard" aria-label="${open ? 'Launches ranked by upvotes' : 'This week\'s lineup'}">
${rows || '<li class="empty">No launches yet.</li>'}
</ol>
${launches.some(l => freeSignal(l.facts) === NEEDS_PAID_LABEL) ? PAID_LAUNCH_NOTE : ''}
${nextLineupHtml(upcoming)}
<section class="cta"><div><h2>Launching <span class="grad">weekly</span>.</h2><p>Makers launch, the community upvotes, the best free tools rise.</p></div><a class="btn pri" href="/#join">Launch your tool</a></section>`;
  }
  return layout({
    title: "This week's free AI tool launches | OpenOrbia",
    description: 'Free AI tools launching on OpenOrbia this week, ranked by community upvotes: open source, or a real free plan, no trial or card to sign up.',
    path: '/launches/',
    body,
  });
}

export function renderNotFound() {
  return layout({
    title: 'Launch not found | OpenOrbia',
    description: 'This launch does not exist.',
    path: '/launches/',
    noindex: true,
    body: `<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That launch <em>is not here</em>.</h1>
<p>The link may be wrong, or the launch has not been added yet. <a href="/launches/">See this week's launches</a>.</p></section>`,
  });
}

// ---- responses ----

const HTML_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'private, no-store', // the upvote button state is per visitor
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "frame-ancestors 'none'",
};
const html = (status, text) => new Response(text, { status, headers: HTML_HEADERS });
const unavailable = () => html(503, layout({
  title: 'Launches | OpenOrbia', description: 'Launches are temporarily unavailable.', path: '/launches/', noindex: true,
  body: '<section class="lboard-hero"><h1>Launches are <em>unavailable</em> right now.</h1><p>Please try again in a minute.</p></section>',
}));

export async function launchResponse({ request, env, params, waitUntil, now = Date.now() }) {
  const slug = String(params?.slug ?? '').replace(/\/+$/, '');
  if (!SLUG_RE.test(slug) || slug.length > 64) return html(404, renderNotFound());
  if (!env.DB) return unavailable();
  try {
    const launch = await getLaunch(env.DB, slug);
    if (!launch) return html(404, renderNotFound());
    countShare({ env, waitUntil }, slug, 'visit', visitSource(request));   // where the visitor came from (lib/share-tracking.js)
    const voted = (await votedSlugs(env, request, launch.launch_week, [slug])).has(slug);
    // its rank in the week, only once voting has opened (before that every launch has 0 and there is no order to show)
    let rank, total, tied;
    if (now >= launchOpensAt(launch.launch_date)) {
      const week = await listWeek(env.DB, launch.launch_week);
      const i = week.findIndex(l => l.slug === slug);
      if (i >= 0) { ({ rank, tied } = rankInfo(week)[i]); total = week.length; }
    }
    return html(200, renderLaunch({ launch, now, voted, rank, total, tied }));
  } catch {
    // the database can't be read: the bundled launch, with voting marked as paused (lib/launch-fallback.js)
    const launch = fallbackLaunch(slug);
    return launch ? html(200, renderLaunch({ launch, now, paused: true })) : unavailable();
  }
}

export async function leaderboardResponse({ request, env, now = Date.now() }) {
  if (!env.DB) return unavailable();
  try {
    const week = await currentWeek(env.DB, now);
    const launches = week ? await listWeek(env.DB, week.week) : [];
    const voted = week && week.open ? await votedSlugs(env, request, week.week, launches.map(l => l.slug)) : new Set();
    return html(200, renderLeaderboard({ week, launches, now, voted, upcoming: nextLineup(week, now) }));
  } catch {
    const week = fallbackCurrentWeek(now);
    return week ? html(200, renderLeaderboard({ week, launches: fallbackWeek(week.week), now, paused: true, upcoming: nextLineup(week, now) })) : unavailable();
  }
}

// GET /api/launches?limit=3 : what the homepage section needs
export async function launchesApiResponse({ request, env, now = Date.now() }) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  const send = (status, body) => new Response(JSON.stringify(body), { status, headers });
  if (!env.DB) return send(503, { ok: false, error: 'Launches are unavailable.' });
  try {
    const limit = Math.min(10, Math.max(1, Number.parseInt(new URL(request.url).searchParams.get('limit') ?? '3', 10) || 3));
    const week = await currentWeek(env.DB, now);
    if (!week) return send(200, { ok: true, now, week: null, open: false, opens_at: null, label: null, opens_text: opensText(), closes_text: closesPhrase(), total: 0, launches: [] });
    // before the lineup is announced (the Wednesday before launch day) the API names no launch and gives no count
    const hidden = !week.open && week.announced === false;
    const all = hidden ? [] : await listWeek(env.DB, week.week);
    const ranks = rankInfo(all);   // over the whole week, so a tie at the edge of `limit` keeps its real rank
    const shown = all.slice(0, limit);
    const voted = week.open ? await votedSlugs(env, request, week.week, shown.map(l => l.slug)) : new Set();
    // while a week is open: the next week, for the homepage's "Next week's launches". Its launches are named only once the lineup is
    // announced (the Wednesday before launch day), the same rule as above; before that only the dates are given.
    let upcoming = null;
    if (week.open) {
      const nx = await weekInfo(env.DB, week.week + 1, now);
      if (nx && !nx.open) {
        const lineup = nx.announced ? await listWeek(env.DB, nx.week) : [];
        upcoming = {
          week: nx.week,
          label: Number.isNaN(nx.opensAt) ? null : dayLabel(nx.opensAt),
          opens_at: Number.isNaN(nx.opensAt) ? null : new Date(nx.opensAt).toISOString(),
          opens_text: opensText(nx.launchDate),
          announced: !!nx.announced,
          lineup_label: Number.isNaN(nx.announcesAt) ? null : dayLabel(nx.announcesAt),
          total: nx.announced ? lineup.length : null,
          launches: lineup.slice(0, 3).map(l => ({ slug: l.slug, name: l.name, tagline: l.tagline, category_name: categoryName(l.category), logo_url: (l.logo_url && thumbUrl(assetUrl(l.logo_url, l.slug))) || null })),
        };
      }
    }
    return send(200, {
      ok: true,
      now,
      week: week.week,
      open: week.open,
      closed: week.closed,
      closes_at: Number.isNaN(week.closesAt) ? null : new Date(week.closesAt).toISOString(),
      opens_at: Number.isNaN(week.opensAt) ? null : new Date(week.opensAt).toISOString(),
      label: Number.isNaN(week.opensAt) ? null : dayLabel(week.opensAt),
      // the wording for the opening and closing times (lib/voting-window.js): "12:00 AM Central", "Sunday at 11:59 PM Central"
      opens_text: opensText(week.launchDate), closes_text: closesPhrase(week.launchDate),
      lineup_at: Number.isNaN(week.announcesAt) || week.announcesAt === undefined ? null : new Date(week.announcesAt).toISOString(),
      total: all.length,
      upcoming,
      voted: [...voted],
      // rank (ties shared, only once voting opened), a checked logo address, the category's name and the free-signal line
      launches: shown.map((l, i) => ({
        slug: l.slug, name: l.name, tagline: l.tagline, category: l.category, category_name: categoryName(l.category),
        logo_url: (l.logo_url && thumbUrl(assetUrl(l.logo_url, l.slug))) || null, votes: week.open ? l.votes : null,
        rank: week.open ? ranks[i].rank : null, tied: week.open ? ranks[i].tied : null, signal: freeSignal(l.facts) || null,
      })),
    });
  } catch {
    return send(500, { ok: false, error: 'Something went wrong.' });
  }
}
