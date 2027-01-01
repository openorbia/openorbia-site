// /launch/<slug>/kit/: the maker kit for one launch. Built only from that launch's own row (launches.json, seeded into D1), so every
// future launch gets one with no extra work. Not indexed and not in the sitemap; linked from the launch page as "Maker kit".
//
// Wording rules for the ready-to-post text: invite people to "check it out" or "try it"; never ask for upvotes or trade votes, and say
// nothing about the tool beyond its listed name, tagline and free facts. test/launch-kit.test.js checks these.
// Copy buttons use the shared [data-copy] handler in public/assets/launch.js; there is no inline script.

import { esc, categoryName } from './html.js';
import { layout } from './layout.js';
import { SLUG_RE } from './launch-data.js';
import { launchOpensAt, launchClosesAt, dayLabelLong, lineupAnnouncedAt } from './time.js';
import { opensText, closesText, closesPhrase } from './voting-window.js';
import { getLaunch } from './launches.js';
import { BADGES } from './makers.js';
import { finishedPlace, winnerSnippets, winnerAlt } from './winners.js';
import { awardPlace, awardSnippets, awardAlt, AWARD_YEAR, AWARDS_PATH } from './awards.js';
import { makerHandle, hasProfile, profileUrl, makerBadgeUrl } from './maker-handle.js';
import { liveSnippets, liveAlt } from './live-badge.js';
import { asset } from './asset-versions.js';
import lineup from '../data/launches.json' with { type: 'json' };

const SITE = 'https://www.openorbia.com';
export const X_MAX = 280;

export const launchUrl = slug => `${SITE}/launch/${encodeURIComponent(slug)}/`;
// The launch link with the place it is posted, so /admin/#shares can count visits from the kit's posts when the app sends no referrer
// (lib/share-tracking.js). Only the place: nothing about the maker or the reader.
export const taggedLaunchUrl = (slug, place) => `${launchUrl(slug)}?via=${encodeURIComponent(place)}`;
export const resultsUrl = week => `${SITE}/launches/week-${encodeURIComponent(week)}/results/`;

// Shorten to `max` characters on a word boundary, ending in "…"
const clip = (s, max) => {
  const t = String(s ?? '').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1), sp = cut.lastIndexOf(' ');
  return `${(sp > max / 2 ? cut.slice(0, sp) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
};
const sentence = s => { const t = String(s ?? '').trim(); return !t || /[.!?…]$/.test(t) ? t : `${t}.`; };

// The X post: what the tool does (its tagline), "launching today on OpenOrbia", the link. Always at most 280 characters, counting the
// link in full (X itself counts any link as 23, so this leaves room).
export function xPost(launch) {
  const link = taggedLaunchUrl(launch.slug, 'x');
  const tail = `\n\nLaunching today on OpenOrbia. Check it out: ${link}`;
  const room = X_MAX - tail.length;
  const head = clip(`${String(launch.name).trim()}: ${sentence(launch.tagline)}`, room);
  return head + tail;
}

// The LinkedIn post, 3 to 4 short lines: what it is for (the tagline), what is free (the listed free tier, when there is one),
// that it launches today, and the link
export function linkedInPost(launch) {
  const free = launch.facts && typeof launch.facts.freeTier === 'string' ? launch.facts.freeTier.trim() : '';
  return [
    `${String(launch.name).trim()}: ${sentence(launch.tagline)}`,
    free ? `Free: ${sentence(free)}` : '',
    'It’s launching today on OpenOrbia.',
    `Try it and tell me what you think: ${taggedLaunchUrl(launch.slug, 'linkedin')}`,
  ].filter(Boolean).join('\n\n');
}

// Plain share links, no third-party scripts. X's web intent (developer.x.com, "Web Intents": twitter.com/intent/tweet?text=) and
// LinkedIn's share URL (learn.microsoft.com, "Share on LinkedIn": linkedin.com/sharing/share-offsite/?url=), which takes only the link.
export const xShareUrl = launch => `https://twitter.com/intent/tweet?text=${encodeURIComponent(xPost(launch))}`;
export const linkedInShareUrl = launch => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(taggedLaunchUrl(launch.slug, 'linkedin'))}`;

// The "Featured on OpenOrbia" badge. The rule on /makers/, approved by Khaja: "Every launch is featured on OpenOrbia from its launch
// day." So the badge is offered only once the launch has opened. The snippets link to the launch page. Since 2026-12-24 (the
// founder's request) there is also the live badge (lib/live-badge.js): offered from the lineup announcement, it shows the launch
// date, then the live rank and upvotes, then the final result.
export const badgeAllowed = (launch, now) => now >= launchOpensAt(launch.launch_date);
export const badgeSnippets = launch => BADGES.map(b => ({
  ...b,
  markdown: `[![Featured on OpenOrbia](${SITE}/badge/${b.file})](${launchUrl(launch.slug)})`,
  html: `<a href="${launchUrl(launch.slug)}"><img src="${SITE}/badge/${b.file}" alt="Featured on OpenOrbia" width="193" height="56"></a>`,
}));

// One line for the maker's README, with the dark badge in front once the badge is allowed
export function readmeLine(launch, now) {
  const line = `${String(launch.name).trim()} is on OpenOrbia: [see the launch](${launchUrl(launch.slug)}).`;
  return badgeAllowed(launch, now) ? `${badgeSnippets(launch)[0].markdown}\n\n${line}` : line;
}

const snippet = (label, text, id) => `<div class="mk-snip kit-snip"><span class="mk-snip-l" id="${id}-l">${esc(label)}</span><pre class="mk-code kit-text" tabindex="0" aria-labelledby="${id}-l"><code id="${id}">${esc(text)}</code></pre><button class="copy" type="button" data-copy="${esc(text)}" data-copied="Copied" aria-describedby="${id}-l">Copy</button></div>`;
const section = (id, heading, body) => `<section class="mk-sec" aria-labelledby="${id}-h"><h2 id="${id}-h">${heading}</h2>\n    ${body}\n  </section>`;

// The live badge, once the lineup is announced: one image that updates itself through the week (lib/live-badge.js)
export const liveAllowed = (launch, now) => now >= lineupAnnouncedAt(launch.launch_date);
function liveSection(launch) {
  const card = (theme, title, panel) => {
    const s = liveSnippets(launch.slug, theme);
    return `<li class="mk-badge"><h3>${esc(title)}</h3><div class="${panel}"><img src="/live-badge/${esc(launch.slug)}.svg${theme === 'light' ? '?theme=light' : ''}" alt="${esc(liveAlt)}" height="56"></div>${snippet('Markdown', s.markdown, `kit-l-${theme}-md`)}${snippet('HTML', s.html, `kit-l-${theme}-html`)}</li>`;
  };
  return `<p class="mk-note"><strong>Do this first, before launch day.</strong> Visitors to your site see your live rank all week and can click through to your launch page. Your own website (footer, home page or a press page) reaches more people than a README.</p>
    <p class="mk-note">Put it up once and leave it there. It updates by itself: your launch date first, then your live rank and upvotes while voting is open, then your final result. It links to your launch page.</p>
    <ul class="mk-badges">${card('dark', 'Dark', 'mk-panel-dark')}${card('light', 'Light', 'mk-panel-light')}</ul>`;
}

// The winner badge, once the week has closed and the launch finished in the top 3 of its category (lib/winners.js)
function winnerSection(launch, { place, week }) {
  const alt = winnerAlt(place, week), s = winnerSnippets(launch.slug, alt);
  return `<p class="mk-note">Congratulations: ${esc(launch.name)} finished ${place.tied ? "tied " : ""}#${esc(place.rank)} in ${esc(categoryName(place.category))} in Launch Week ${esc(week)}. Show it off; the badge links to your launch page.</p>
    <div class="mk-badge"><div class="mk-panel-dark"><img src="/winner-badge/${esc(launch.slug)}.svg" alt="${esc(alt)}" width="240" height="56"></div>${snippet("Markdown", s.markdown, "kit-w-md")}${snippet("HTML", s.html, "kit-w-html")}</div>
    <p class="mk-note"><a href="/hall-of-fame/">See the Hall of Fame</a></p>`;
}

// The Best of the year badge, once the yearly awards are final and the launch was a Weekly champion (lib/awards.js)
function awardSection(launch, place) {
  const alt = awardAlt(place);
  const card = (theme, title, panel) => { const s = awardSnippets(launch.slug, alt, theme);
    return `<li class="mk-badge"><h3>${esc(title)}</h3><div class="${panel}"><img src="/award-badge/${esc(launch.slug)}.svg${theme === 'light' ? '?theme=light' : ''}" alt="${esc(alt)}" width="280" height="56"></div>${snippet('HTML', s.html, `kit-a-html-${theme}`)}${snippet('Markdown', s.markdown, `kit-a-md-${theme}`)}</li>`; };
  return `<p class="mk-note">Congratulations: ${esc(launch.name)} is one of OpenOrbia's Best of ${esc(AWARD_YEAR)} Weekly champions, ${place.tied ? 'tied for ' : ''}#1 in ${esc(categoryName(place.category))} in Launch Week ${esc(place.week)}. The badge is optional and links to your launch page. It works best on your own website: the footer, home page or press page. Pick the version that suits your site's background.</p>
    <ul class="mk-badges">${card('dark', 'Dark sites and GitHub', 'mk-panel-dark')}${card('light', 'White sites', 'mk-panel-light')}</ul>
    <p class="mk-note"><a href="${AWARDS_PATH}">See the Best of ${esc(AWARD_YEAR)}</a></p>`;
}

// Tagged links to the maker's own site, one per place they post, so their own analytics shows which post sent each visitor.
// Parameter names from Google Analytics Help (lib/utm-builder.js GA_DOC). Built on the server; nothing is tracked by OpenOrbia.
export const UTM_CAMPAIGN = 'openorbia_launch';
export const UTM_CHANNELS = [
  ['X', 'x', 'social'], ['LinkedIn', 'linkedin', 'social'], ['Reddit', 'reddit', 'social'], ['Newsletter', 'newsletter', 'email'],
];
export function taggedSiteUrl(site, source, medium) {
  let u;
  try { u = new URL(String(site || '')); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (/(^|\.)(github\.com|gitlab\.com|huggingface\.co)$/i.test(u.hostname)) return null;   // they don't show the owner campaign data
  u.searchParams.set('utm_source', source); u.searchParams.set('utm_medium', medium); u.searchParams.set('utm_campaign', UTM_CAMPAIGN);
  return u.href;
}
export const utmBuilderLink = site => `/tools/utm-builder/?${new URLSearchParams({ page: site, campaign: UTM_CAMPAIGN })}`;
function taggedSection(launch) {
  const site = launch.website_url;
  if (!taggedSiteUrl(site, 'x', 'social')) return '';
  return section('kit-utm', 'Tagged links to your site', `<p class="mk-note">Linking to ${esc(launch.name)}’s own site when you post about the launch? Use the link for each place, and your analytics shows which post sent each visitor. Nothing is tracked by OpenOrbia.</p>
    ${UTM_CHANNELS.map(([label, source, medium]) => snippet(label, taggedSiteUrl(site, source, medium), `kit-utm-${source}`)).join('\n    ')}
    <p class="mk-note kit-fine">Posting somewhere else? <a href="${esc(utmBuilderLink(site))}">Make your own in the UTM link builder</a>, already filled in with your site.</p>`);
}

// Launch buddies (2026-12-30): the other launches in the same Launch Week, from data/launches.json, so makers can find and share each
// other's launches, once the week's lineup is announced (liveAllowed). Public facts only (name, tagline, launch page); nobody is asked to vote and nothing is tracked.
export const weekNeighbours = (launch, launches = lineup.launches || []) =>
  launches.filter(l => l && l.slug !== launch.slug && l.launch_date === launch.launch_date && SLUG_RE.test(l.slug || ''));
function buddiesSection(launch, neighbours) {
  const list = neighbours.length
    ? `<p class="mk-note">These makers launch in Launch Week ${esc(launch.launch_week)} with you. Many makers share each other’s launches with their followers, so more people find every tool that week. Share the ones you like; please don’t trade votes.</p>
    <ul class="mk-list">${neighbours.map(l => `<li><a href="/launch/${esc(l.slug)}/">${esc(l.name)}</a>: ${esc(l.tagline || '')}</li>`).join('')}</ul>`
    : '<p class="mk-note">The rest of your Launch Week lineup appears here once it is announced.</p>';
  return `${list}
    <p class="mk-note"><b>Know a maker with a free tool?</b> Send them to <a href="/submit/">openorbia.com/submit</a> and ask them to put “${esc(launch.name)}” in “Did another maker send you?”. When their tool passes our check, your next launch is reviewed first.</p>`;
}

export function renderKit({ launch, now, winner = null, award = null, neighbours = weekNeighbours(launch), launches = undefined }) {
  const link = launchUrl(launch.slug);
  const opensAt = launchOpensAt(launch.launch_date), closesAt = launchClosesAt(launch.launch_date);
  const launchDay = Number.isNaN(opensAt) ? '' : dayLabelLong(opensAt);
  const closeDay = Number.isNaN(closesAt) ? '' : dayLabelLong(closesAt);
  const closed = !Number.isNaN(closesAt) && now >= closesAt;
  const allowed = badgeAllowed(launch, now);

  const badges = allowed
    ? `<p class="mk-note">Your launch is featured, so you can show it off. Each badge links to your launch page. <strong>Best place: your own website</strong>, in the footer, on your home page or on a press or “As seen on” page, where your visitors see it. A badge in a GitHub README is nice too, but it reaches only people already on GitHub.</p>
    <ul class="mk-badges">${badgeSnippets(launch).map(b => `<li class="mk-badge"><h3>${esc(b.title)}</h3><div class="${b.panel}"><img src="/badge/${esc(b.file)}" alt="Featured on OpenOrbia badge, ${esc(b.key)} version" width="193" height="56"></div>${snippet('Markdown', b.markdown, `kit-b-${b.key}-md`)}${snippet('HTML', b.html, `kit-b-${b.key}-html`)}</li>`).join('')}</ul>`
    : `<p class="mk-note">The “Featured on OpenOrbia” badge is for tools that are featured, and your launch is featured from launch day${launchDay ? `, ${esc(launchDay)}` : ''}. Your badge snippets appear here then.</p>`;

  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/launch/${esc(launch.slug)}/">${esc(launch.name)}</a><span aria-hidden="true">/</span><span>Maker kit</span></nav>
<div class="mk kit">
  <section class="mk-hero" aria-labelledby="kit-h">
    <span class="badge"><i></i>Maker kit</span>
    <h1 id="kit-h">Share <em>${esc(launch.name)}</em>.</h1>
    <p class="mk-note">Everything to share your launch: your link, posts you can copy, a badge and the key dates. Invite people to check it out; please don’t ask for upvotes.</p>
  </section>

  ${section('kit-card', 'Launch card', `<p class="mk-note">An image for your launch post, 1200 × 630, the size X and LinkedIn show best. Download it and attach it to your post.</p>
    <div class="lcard-wrap"><canvas id="lcard" class="lcard" width="1200" height="630" role="img" aria-label="${esc(`Launch card: ${launch.name}, launching on OpenOrbia in Launch Week ${launch.launch_week}`)}" data-slug="${esc(launch.slug)}" data-name="${esc(launch.name)}" data-tagline="${esc(launch.tagline)}" data-week="${esc(launch.launch_week)}" data-day="${esc(launchDay ? launchDay.replace(/,\s*\d{4}$/, '') : '')}" data-logo="${esc(typeof launch.logo_url === 'string' && launch.logo_url.startsWith('/') ? launch.logo_url : '')}"></canvas></div>
    <p class="kit-share"><button class="btn pri" type="button" id="lcard-dl">Download PNG</button></p>
    <script src="${asset('launch-card.js')}" defer></script>`)}

  ${section('kit-link', 'Your launch link', snippet('Launch page', link, 'kit-link'))}

  ${liveAllowed(launch, now) ? section('kit-live', 'Live badge: add it before launch day', liveSection(launch)) : ''}

  ${section('kit-posts', 'Ready-to-post text', `<p class="mk-note">Post these on launch day. Edit them as you like; keep to what your tool really does.</p>
    ${snippet(`X post (${xPost(launch).length} of ${X_MAX} characters)`, xPost(launch), 'kit-x')}
    ${snippet('LinkedIn post', linkedInPost(launch), 'kit-li')}
    <p class="kit-share"><a class="btn ghost" href="${esc(xShareUrl(launch))}" target="_blank" rel="noopener">Share on X ↗</a><a class="btn ghost" href="${esc(linkedInShareUrl(launch))}" target="_blank" rel="noopener">Share on LinkedIn ↗</a></p>
    <p class="mk-note kit-fine">LinkedIn’s share link only takes your launch link, so paste the post text yourself.</p>`)}

  ${section('kit-buddies', 'Your Launch Week neighbours', buddiesSection(launch, liveAllowed(launch, now) ? neighbours : []))}

  ${taggedSection(launch)}

  ${section('kit-badge', 'Badge', badges)}

  ${winner ? section('kit-winner', 'Winner badge', winnerSection(launch, winner)) : ''}

  ${award ? section('kit-award', `Best of ${AWARD_YEAR} badge`, awardSection(launch, award)) : ''}

  ${hasProfile(launch.maker_name, now, launches) ? section('kit-profile', 'Your maker profile', (() => {
    const h = makerHandle(launch.maker_name), alt = `${launch.maker_name} on OpenOrbia`;
    return `<p class="mk-note">All your OpenOrbia launches and results on one page: <a href="/maker/${esc(h)}/">${esc(profileUrl(h))}</a>. Its badge counts your launches and top 3 finishes by itself, so it suits your website footer or about page, your bio, or your GitHub profile. Optional, like every badge.</p>
    <div class="mk-badge"><div class="mk-panel-dark"><img src="/maker-badge/${esc(h)}.svg" alt="${esc(alt)}" height="56"></div>${snippet('Markdown', `[![${alt}](${makerBadgeUrl(h)})](${profileUrl(h)})`, 'kit-p-md')}${snippet('HTML', `<a href="${profileUrl(h)}"><img src="${makerBadgeUrl(h)}" alt="${esc(alt)}" height="56"></a>`, 'kit-p-html')}</div>`;
  })()) : ''}

  ${section('kit-readme', 'README snippet', `<p class="mk-note">One line for your README.</p>
    ${snippet('Markdown', readmeLine(launch, now), 'kit-readme-md')}`)}

  ${section('kit-dates', 'Key dates', `<ul class="mk-list">
      <li><b>Launch day:</b> ${launchDay ? `${esc(launchDay)}, ${esc(opensText(launch.launch_date))}` : 'to be announced'}.</li>
      <li><b>Voting closes:</b> ${closeDay ? `${esc(closeDay)}, ${esc(closesText(launch.launch_date))}` : esc(`${closesPhrase()}`)}.</li>
      <li><b>Results:</b> <a href="${esc(resultsUrl(launch.launch_week))}">Launch Week ${esc(launch.launch_week)} results</a>${closed ? '' : ' (the final ranks appear when voting closes)'}.</li>
    </ul>`)}
</div>`;

  return layout({
    title: `Maker kit: ${launch.name} | OpenOrbia`,
    description: `Links, posts, badge and key dates for sharing the ${launch.name} launch on OpenOrbia.`,
    path: `/launch/${launch.slug}/kit/`,
    noindex: true,
    body,
  });
}

const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex' };
const notFound = () => new Response(layout({
  title: 'Maker kit not found | OpenOrbia', description: 'This launch does not exist.', path: '/launches/', noindex: true,
  body: '<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That launch <em>is not here</em>.</h1><p><a href="/launches/">See this week’s launches</a>.</p></section>',
}), { status: 404, headers: { ...HEADERS, 'cache-control': 'no-store' } });
const unavailable = () => new Response(layout({
  title: 'Maker kit | OpenOrbia', description: 'The maker kit is temporarily unavailable.', path: '/launches/', noindex: true,
  body: '<section class="lboard-hero"><h1>The maker kit is <em>unavailable</em> right now.</h1><p>Please try again in a minute.</p></section>',
}), { status: 503, headers: { ...HEADERS, 'cache-control': 'no-store' } });

export async function kitResponse({ env, params, now = Date.now(), launches = undefined }) {
  const slug = String(params?.slug ?? '').replace(/\/+$/, '');
  if (!SLUG_RE.test(slug) || slug.length > 64) return notFound();
  if (!env.DB) return unavailable();
  try {
    const launch = await getLaunch(env.DB, slug);
    if (!launch) return notFound();
    const winner = await finishedPlace(env.DB, launch, now);
    const award = winner && String(launch.launch_date).startsWith(`${AWARD_YEAR}-`) ? await awardPlace(env.DB, launch.slug, now) : null;   // only a weekly winner can be a champion
    return new Response(renderKit({ launch, now, winner, award, launches }), { headers: HEADERS });
  } catch {
    return unavailable();
  }
}
