// /maker/<handle>/: a maker's profile (founder's request, 2026-12-30): every launch they made on OpenOrbia, how each one finished,
// their Best of the year award, and a badge for their own site, GitHub or bio. A page makers are proud to link to.
//
// Only what their launch pages already show publicly: the maker name, the maker links and story they gave, and each launch's own
// results. No email or anything private. The handle comes from the maker name ("Zackriya Solutions" -> zackriya-solutions), so all
// launches with the same maker name share one profile. A launch shows up once its lineup is announced (the same rule as the live
// badge), launches hidden in the admin are left out, and ranks come from lib/winners.js and lib/awards.js, so a profile never claims
// more than the results pages do.
//
//   /maker/<handle>/            the profile; noindex when it has a single launch, no top 3 place and no story (thin page)
//   /maker-badge/<handle>.svg   "Maker on OpenOrbia" with their launch and top 3 counts, linking to the profile

import { esc, number, categoryName, initial } from './html.js';
import { layout } from './layout.js';
import { httpsUrl } from './launch-data.js';
import { getLaunch } from './launches.js';
import { finishedPlace } from './winners.js';
import { awardPlace, AWARD_YEAR, AWARDS_PATH } from './awards.js';
import { logo } from './pages.js';
import { launchOpensAt, launchClosesAt, dayLabelLong } from './time.js';
import { HANDLE_RE, makerHandle, makerSlugs, profileUrl, makerBadgeUrl } from './maker-handle.js';
export { HANDLE_RE, makerHandle, makerSlugs, makerList, profilePath, profileUrl, makerBadgeUrl } from './maker-handle.js';

// The profile's data: { name, links, story, items: [{ launch, status, place, award }], stats } or null when there's nothing to show
export async function loadProfile(db, handle, now = Date.now(), launches = undefined) {
  const items = [];
  for (const slug of makerSlugs(handle, now, launches)) {
    const launch = await getLaunch(db, slug);
    if (!launch) continue;   // hidden in the admin, or not seeded
    const done = await finishedPlace(db, launch, now);
    const award = done && String(launch.launch_date).startsWith(`${AWARD_YEAR}-`) ? await awardPlace(db, slug, now) : null;
    const status = now >= launchClosesAt(launch.launch_date) ? 'closed' : now >= launchOpensAt(launch.launch_date) ? 'live' : 'upcoming';
    items.push({ launch, status, place: done ? done.place : null, award });
  }
  if (!items.length) return null;
  const newest = items[items.length - 1].launch;
  const links = [];
  const seen = new Set();
  for (const { launch } of [...items].reverse()) {
    for (const l of Array.isArray(launch.maker_links) ? launch.maker_links : []) {
      const url = l && httpsUrl(l.url);
      if (l && l.label && url && !seen.has(url)) { seen.add(url); links.push({ label: String(l.label), url }); }
    }
  }
  const story = [...items].reverse().map(i => i.launch.maker_story).find(s => s && String(s).trim()) || '';
  const stats = {
    launches: items.length,
    podiums: items.filter(i => i.place).length,
    champions: items.filter(i => i.award).length,
    upvotes: items.filter(i => i.status !== 'upcoming').reduce((n, i) => n + (i.launch.votes || 0), 0),
  };
  // two links with the same label ("GitHub", "GitHub") are told apart by their address: "GitHub: NVIDIA-NeMo"
  const count = {}; for (const l of links) count[l.label] = (count[l.label] || 0) + 1;
  const where = url => { try { const u = new URL(url); const path = u.pathname.replace(/\/+$/, '').split('/').filter(Boolean); return path.length ? path.slice(-1)[0] : u.hostname.replace(/^www\./, ''); } catch { return ''; } };
  const named = links.map(l => (count[l.label] > 1 && where(l.url) ? { ...l, label: `${l.label}: ${where(l.url)}` } : l));
  return { handle, name: newest.maker_name, links: named.slice(0, 6), story, items: items.reverse(), stats };
}

const resultText = ({ launch, status, place }) => {
  if (status === 'upcoming') return `Launching ${dayLabelLong(launchOpensAt(launch.launch_date))}`;
  if (status === 'live') return `Live now in Launch Week ${launch.launch_week}`;
  if (place) return `${place.tied ? 'Tied for ' : ''}#${place.rank} in ${categoryName(place.category)}, Launch Week ${launch.launch_week}`;
  return `Launched in Launch Week ${launch.launch_week}`;
};

export function renderProfile(p) {
  const { name, links, story, items, stats, handle } = p;
  const linkHtml = links.length ? `<p class="mp-links">${links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener me">${esc(l.label)} ↗</a>`).join('')}</p>` : '';
  const statList = `<ul class="hof-stats"><li><b>${number(stats.launches)}</b> launch${stats.launches === 1 ? '' : 'es'}</li>${stats.podiums ? `<li><b>${number(stats.podiums)}</b> top 3 finish${stats.podiums === 1 ? '' : 'es'}</li>` : ''}${stats.champions ? `<li><b>${number(stats.champions)}</b> Best of ${esc(AWARD_YEAR)} champion${stats.champions === 1 ? '' : 's'}</li>` : ''}${stats.upvotes ? `<li><b>${number(stats.upvotes)}</b> upvotes</li>` : ''}</ul>`;
  const cards = items.map(i => `<li class="mp-item${i.place && i.place.rank === 1 ? ' mp-first' : ''}">${logo(i.launch, 48)}<div class="mp-main"><a class="mp-name" href="/launch/${esc(i.launch.slug)}/"><b>${esc(i.launch.name)}</b></a><span class="mp-tag">${esc(i.launch.tagline)}</span><span class="mp-res">${i.place && i.place.rank === 1 ? '<span aria-hidden="true">🏆 </span>' : ''}${esc(resultText(i))}${i.status !== 'upcoming' ? ` · ${number(i.launch.votes || 0)} upvote${i.launch.votes === 1 ? '' : 's'}` : ''}</span>${i.award ? `<a class="mp-award" href="${AWARDS_PATH}">Best of ${esc(AWARD_YEAR)} · Weekly champion</a>` : ''}</div></li>`).join('');
  const alt = `${name} on OpenOrbia`;
  const snippet = `<a href="${profileUrl(handle)}"><img src="${makerBadgeUrl(handle)}" alt="${esc(alt)}" height="56"></a>`;
  const md = `[![${alt}](${makerBadgeUrl(handle)})](${profileUrl(handle)})`;
  const thin = stats.launches < 2 && !stats.podiums && !story;
  return layout({
    title: `${name}: maker on OpenOrbia`,
    description: `${name}'s free AI tool launches on OpenOrbia: ${items.slice(0, 3).map(i => i.launch.name).join(', ')}${items.length > 3 ? ' and more' : ''}, with each launch's final community result.`,
    path: `/maker/${handle}/`,
    noindex: thin,
    body: `<section class="lboard-hero hof-hero mp-hero"><span class="badge"><i></i>Maker</span>
<div class="mp-head"><span class="avatar mp-avatar" aria-hidden="true">${esc(initial(name))}</span><h1>${esc(name)}</h1></div>
${linkHtml}${statList}</section>
${story ? `<section class="hof-week mp-story" aria-labelledby="mp-s"><h2 id="mp-s">From the maker</h2>${String(story).split(/\n{2,}/).map(t => `<p>${esc(t.trim())}</p>`).join('')}</section>` : ''}
<section class="hof-week" aria-labelledby="mp-l"><h2 id="mp-l">Launches</h2><ol class="mp-list">${cards}</ol>
<p class="aw-note">Results are final community upvotes from each Launch Week. <a href="/how-voting-works/">How voting works</a> · <a href="/hall-of-fame/">Hall of Fame</a></p></section>
<section class="hof-week mp-badge" aria-labelledby="mp-b"><h2 id="mp-b">Are you ${esc(name)}?</h2>
<p class="aw-note">Show your OpenOrbia launches on your website, GitHub profile or bio. The badge counts your launches and top 3 finishes by itself and links here. It's optional and never affects anything on OpenOrbia.</p>
<p><img src="/maker-badge/${esc(handle)}.svg" alt="${esc(alt)}" height="56"></p>
<p class="aw-note"><b>HTML</b></p><pre class="mp-code"><code>${esc(snippet)}</code></pre>
<p class="aw-note"><b>Markdown</b></p><pre class="mp-code"><code>${esc(md)}</code></pre></section>`,
  });
}

// 250 x 56, the same look as the other OpenOrbia badges. Escaped text and system fonts, so it loads nothing from outside.
export function makerBadgeSvg({ name, launches, podiums }) {
  const label = 'Maker on OpenOrbia';
  const sub = `${launches} launch${launches === 1 ? '' : 'es'}${podiums ? ` · ${podiums} top 3 finish${podiums === 1 ? '' : 'es'}` : ''}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="250" height="56" viewBox="0 0 250 56" role="img" aria-labelledby="mt">
<title id="mt">${esc(`${name}: ${label}, ${sub}`)}</title>
<defs><linearGradient id="mm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b7cff"/><stop offset="1" stop-color="#7a4dff"/></linearGradient></defs>
<rect x=".75" y=".75" width="248.5" height="54.5" rx="14" fill="#0b1020" stroke="#3a4678" stroke-width="1.5"/>
<circle cx="28" cy="28" r="15" fill="url(#mm)"/>
<text x="28" y="33" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="13" font-weight="800" fill="#ffffff">${esc(initial(name))}</text>
<text x="54" y="25" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="14" font-weight="700" fill="#f1f4ff">${esc(label)}</text>
<text x="54" y="42" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-size="11.5" fill="#9fb2ff">${esc(sub)}</text>
</svg>
`;
}

const HTML = { 'content-type': 'text/html; charset=utf-8' };
const notFound = () => new Response(layout({
  title: 'Maker not found | OpenOrbia', description: 'There is no maker profile at this address.', path: '/launches/', noindex: true,
  body: '<section class="lboard-hero"><span class="badge"><i></i>404</span><h1>That maker <em>is not here</em>.</h1><p><a href="/launches/">See this week’s launches</a>.</p></section>',
}), { status: 404, headers: { ...HTML, 'cache-control': 'no-store' } });
const unavailable = () => new Response('Maker profiles are unavailable right now.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function makerProfileResponse({ env, params, now = Date.now(), launches = undefined }) {
  const handle = String(params?.handle ?? '').replace(/\/+$/, '');
  if (!HANDLE_RE.test(handle) || !makerSlugs(handle, now, launches).length) return notFound();
  if (!env.DB) return unavailable();
  try {
    const p = await loadProfile(env.DB, handle, now, launches);
    if (!p) return notFound();
    return new Response(renderProfile(p), { status: 200, headers: { ...HTML, 'cache-control': 'public, max-age=900' } });
  } catch {
    return unavailable();
  }
}

const SVG_HEADERS = { 'content-type': 'image/svg+xml; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" };
const svgMissing = status => new Response('Not found', { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function makerBadgeResponse({ env, params, now = Date.now(), launches = undefined }) {
  const m = /^([a-z0-9-]{1,48})\.svg$/.exec(String(params?.file ?? ''));
  if (!m || !HANDLE_RE.test(m[1]) || !makerSlugs(m[1], now, launches).length) return svgMissing(404);
  if (!env.DB) return svgMissing(503);
  try {
    const p = await loadProfile(env.DB, m[1], now, launches);
    if (!p) return svgMissing(404);
    return new Response(makerBadgeSvg({ name: p.name, launches: p.stats.launches, podiums: p.stats.podiums }), { status: 200, headers: { ...SVG_HEADERS, 'cache-control': 'public, max-age=3600' } });
  } catch {
    return svgMissing(503);
  }
}
