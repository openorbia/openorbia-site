// "Is this tool already here?" for /submit/: when a maker pastes a link (lib/lookup.js), it is matched against the tools on /tools/
// (public/assets/tools.js), the Launch Week tools (data/launches.json) and the submissions not yet decided (D1), so nobody sends the
// same tool twice or wonders whether their email arrived. Only the link is compared, never names.
//
// A link becomes a key: a GitHub repository is "gh:owner/repo"; a website is its host (without "www.") and path, without a trailing
// slash, the query or the fragment. A listed site at its root (pepys.co) also matches any page of that site (pepys.co/pricing);
// a listed page deeper in a site (a host with many tools, such as uvstoolhub.com/tools/background-remover) matches only that page.

import data from '../data/launches.json' with { type: 'json' };
import { TOOLS } from '../public/assets/tools.js';
import { launchCanonicalPath } from './launch-canonical.js';

const OPEN = ['new', 'checking', 'confirmed', 'needs_changes'];   // a submission that is still being decided (lib/slots.js)

// -> { key, host, root } for an https link, or null
export function linkKey(value) {
  let u;
  try { u = new URL(String(value || '').trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const parts = u.pathname.split('/').filter(Boolean).map(p => p.toLowerCase());
  if (host === 'github.com') return parts.length >= 2 ? { key: `gh:${parts[0]}/${parts[1].replace(/\.git$/, '')}`, host, root: false } : null;
  const path = parts.join('/');
  return { key: path ? `${host}/${path}` : host, host, root: !path };
}

function listedLinks() {
  const out = [];
  const add = (link, entry) => { const k = linkKey(link); if (k) out.push({ ...k, ...entry }); };
  for (const t of TOOLS) {
    const entry = { name: t.name, href: `/tool/${t.slug}/`, where: 'tools' };
    if (t.github) add(t.github, entry);
    else if (t.repo && !t.repo.startsWith('web:')) add(`https://github.com/${t.repo}`, entry);
    if (t.website) add(t.website, entry);
  }
  for (const l of data.launches) {
    const entry = { name: l.name, href: launchCanonicalPath(l), where: 'launch', week: l.launch_week || l.launch_date || '' };
    if (l.repo_url) add(l.repo_url, entry);
    if (l.website_url) add(l.website_url, entry);
  }
  return out;
}
let LISTED = null;

const same = (a, b) => a.key === b.key || (b.root && !a.key.startsWith('gh:') && a.host === b.host);

// -> { name, href, where: 'tools' | 'launch' } for the first listed tool with this link, or null
export function findListed(link) {
  const k = linkKey(link);
  if (!k) return null;
  LISTED ||= listedLinks();
  const hit = LISTED.find(l => same(k, l));
  return hit ? { name: hit.name, href: hit.href, where: hit.where } : null;
}

// -> { date: 'YYYY-MM-DD' } when a submission still being decided has the same link, or null. Never throws: a database that can't be
// read just means no warning.
export async function findSubmitted(db, link) {
  const k = linkKey(link);
  if (!k || !db) return null;
  try {
    const { results } = await db.prepare(`SELECT url, created_at FROM submissions WHERE url LIKE ? AND status IN (${OPEN.map(() => '?').join(', ')}) ORDER BY id DESC LIMIT 20`)
      .bind(`%${k.host}%`, ...OPEN).all();
    const hit = (results || []).find(r => { const s = linkKey(r.url); return s && (same(k, s) || same(s, k)); });
    return hit ? { date: String(hit.created_at || '').slice(0, 10) } : null;
  } catch {
    return null;
  }
}

// -> { listed, submitted } (either may be null): what /api/lookup adds to its answer as "already"
export async function findDuplicate(db, link) {
  const listed = findListed(link);
  return { listed, submitted: listed ? null : await findSubmitted(db, link) };
}
