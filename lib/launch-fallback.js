// When D1 can't be read (Cloudflare's free plan stops reads for the rest of the UTC day once 5 million rows have been read), the
// launch pages fall back to the launches bundled with the site (data/launches.json, the same file the database is loaded from), so
// the lineup, the facts and the screenshots stay up. Upvote counts live only in the database, so they are not shown and voting is
// marked as paused; nothing is invented. The pages say so in plain words (lib/pages.js PAUSED_NOTE).

import data from '../data/launches.json' with { type: 'json' };
import { launchesToLoad } from './self-seed.js';
import { launchOpensAt, launchClosesAt, lineupAnnouncedAt } from './time.js';

const shape = l => ({
  slug: l.slug, name: l.name, tagline: l.tagline, description: l.description, category: l.category, repo_url: l.repo_url ?? null,
  website_url: l.website_url ?? null, logo_url: l.logo_url ?? null, screenshots: l.screenshots || [], video_url: l.video_url ?? null,
  maker_name: l.maker_name, maker_links: l.maker_links || [], maker_story: l.maker_story ?? '', license: l.license, launch_week: Number(l.launch_week),
  launch_date: l.launch_date, facts: l.facts || {}, votes: 0,
});

let cached = null;
export function bundledLaunches(file = data) {
  if (file !== data) return launchesToLoad(file).map(shape);
  return (cached ||= launchesToLoad(data).map(shape));
}

const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'en', { sensitivity: 'base' });

// Same answer as lib/launches.js currentWeek, from the bundled file
export function fallbackCurrentWeek(now, launches = bundledLaunches()) {
  const first = new Map();
  for (const l of launches) if (!first.has(l.launch_week) || l.launch_date < first.get(l.launch_week)) first.set(l.launch_week, l.launch_date);
  const weeks = [...first].sort((a, b) => a[0] - b[0]).map(([week, launchDate]) => ({ week, launchDate, opensAt: launchOpensAt(launchDate), closesAt: launchClosesAt(launchDate), announcesAt: lineupAnnouncedAt(launchDate) }));
  if (!weeks.length) return null;
  const started = weeks.filter(w => now >= w.opensAt);
  const pick = started.length ? started[started.length - 1] : weeks[0];
  return { ...pick, open: now >= pick.opensAt, closed: now >= pick.closesAt, announced: now >= pick.announcesAt };
}

export const fallbackWeek = (week, launches = bundledLaunches()) => launches.filter(l => l.launch_week === week).sort(byName);
export const fallbackLaunch = (slug, launches = bundledLaunches()) => launches.find(l => l.slug === slug) || null;
