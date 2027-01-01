// Maker profile addresses (lib/maker-profiles.js), from the bundled launch data only, so the sitemap, launch pages and maker kits can
// link to a profile without reading the database or importing the page code.

import data from '../data/launches.json' with { type: 'json' };
import { lineupAnnouncedAt } from './time.js';

const SITE = 'https://www.openorbia.com';
export const HANDLE_RE = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

// "Zackriya Solutions" -> "zackriya-solutions"; letters and digits only (accents dropped), at most 48 characters; null when nothing is left
export function makerHandle(name) {
  const h = String(name ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/g, '');
  return h && HANDLE_RE.test(h) ? h : null;
}
export const profilePath = name => { const h = makerHandle(name); return h ? `/maker/${h}/` : null; };
export const profileUrl = h => `${SITE}/maker/${h}/`;
export const makerBadgeUrl = h => `${SITE}/maker-badge/${h}.svg`;

// The launches of one maker from the bundled data (no database read): slugs whose lineup has been announced, oldest first
export function makerSlugs(handle, now = Date.now(), launches = data.launches) {
  return (launches || [])
    .filter(l => l && !l.sample && l.launch_date && makerHandle(l.maker_name) === handle && now >= lineupAnnouncedAt(l.launch_date))
    .sort((a, b) => a.launch_date.localeCompare(b.launch_date) || a.name.localeCompare(b.name))
    .map(l => l.slug);
}

// Does this maker's profile page exist yet? Only once one of their lineups is announced (makerSlugs); before that, a link to it is a 404
export const hasProfile = (name, now = Date.now(), launches = data.launches) => { const h = makerHandle(name); return !!h && makerSlugs(h, now, launches).length > 0; };

// Every maker with at least one announced launch: [{ handle, name, count }] (for the sitemap)
export function makerList(now = Date.now(), launches = data.launches) {
  const map = new Map();
  for (const l of launches || []) {
    if (!l || l.sample || !l.launch_date || now < lineupAnnouncedAt(l.launch_date)) continue;
    const h = makerHandle(l.maker_name);
    if (!h) continue;
    const m = map.get(h) || { handle: h, name: l.maker_name, count: 0 };
    m.count++;
    map.set(h, m);
  }
  return [...map.values()];
}

