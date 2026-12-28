// Weekly check of which launches link back to OpenOrbia from their own website (scripts/check-backlinks.mjs,
// .github/workflows/backlink-check.yml). A link from a maker's site (the Live or Verified Free badge, or any link) is what helps
// OpenOrbia in search; a badge in a GitHub README does not count the same, because GitHub marks README links "nofollow". This only
// reads each launch's own website address, once a week, and reports. It never contacts anyone: reminders are drafted by hand, and a
// listing never depends on a link back. The pure parts are here, so test/backlink-check.test.js checks them without the network.

import { launchOpensAt, lineupAnnouncedAt } from './time.js';
import { codeSpan } from './source-check.js';

export const OWN = /^(?:www\.)?openorbia\.com$/i;

// Does a page link to openorbia.com? { found, dofollow, where: the first link's path }
export function linksBack(html) {
  let found = false, dofollow = false, where = '';
  for (const m of String(html).matchAll(/<a\b([^>]*)>/gi)) {
    const attrs = m[1];
    const href = (attrs.match(/\shref\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (!href) continue;
    let u; try { u = new URL(href.replace(/&amp;/g, '&')); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || !OWN.test(u.hostname)) continue;
    const rel = ((attrs.match(/\srel\s*=\s*["']([^"']*)["']/i) || [])[1] || '').toLowerCase();
    const follows = !/\b(nofollow|ugc|sponsored)\b/.test(rel);
    if (!found) where = u.pathname;
    found = true;
    if (follows) { dofollow = true; where = u.pathname; break; }
  }
  return { found, dofollow, where };
}

// The launches to check: those with their own website (not GitHub), whose lineup has been announced
export function dueLaunches(launches, now = Date.now()) {
  return launches.filter(l => {
    if (!l.website_url) return false;
    let host; try { host = new URL(l.website_url).hostname; } catch { return false; }
    if (host === 'github.com' || host.endsWith('.github.com')) return false;
    return now >= lineupAnnouncedAt(l.launch_date);
  }).sort((a, b) => a.launch_date.localeCompare(b.launch_date) || a.slug.localeCompare(b.slug));
}

const started = (l, now) => now >= launchOpensAt(l.launch_date);

// Markdown for the issue. rows = [{ launch, status: 'dofollow' | 'nofollow' | 'none' | 'error', detail }]
export function buildReport(rows, { date, now = Date.now() }) {
  const by = s => rows.filter(r => r.status === s);
  const yes = by('dofollow'), nf = by('nofollow'), none = by('none'), err = by('error');
  const line = r => `- **${r.launch.name}** (${r.launch.launch_date}) ${codeSpan(r.launch.website_url)}${r.detail ? ` (${codeSpan(r.detail)})` : ''}`;
  const out = [`# Who links to OpenOrbia, ${date}`, '',
    `${rows.length} launches with their own website checked (their home page, as listed). ${yes.length} link to OpenOrbia, ${nf.length} link with "nofollow", ${none.length} don't link yet, ${err.length} could not be read.`, '',
    'A listing never depends on this. It shows where a friendly reminder about the badge (from the launch kit) could help.'];
  if (yes.length) out.push('', '## Links to OpenOrbia', '', ...yes.map(line));
  if (nf.length) out.push('', '## Links with "nofollow"', '', ...nf.map(line));
  const due = none.filter(r => started(r.launch, now));
  const soon = none.filter(r => !started(r.launch, now));
  if (due.length) out.push('', '## No link yet: launched', '', ...due.map(line));
  if (soon.length) out.push('', '## No link yet: launching soon', '', ...soon.map(line));
  if (err.length) out.push('', '<details><summary>Could not be read (' + err.length + ')</summary>', '', ...err.map(line), '', '</details>');
  return out.join('\n') + '\n';
}

// Listings: pages on other sites that list OpenOrbia (data/listed-on.json). rows = [{ page: { name, url }, status, detail }].
// A listing whose link is gone or turned nofollow is a link to ask back (link reclamation); a page that could not be read is
// reported apart, never as lost, because many directories block automated readers.
export function buildListingsReport(rows) {
  if (!rows.length) return '';
  const by = s => rows.filter(r => r.status === s);
  const line = r => `- **${r.page.name}** ${codeSpan(r.page.url)}${r.detail ? ` (${codeSpan(r.detail)})` : ''}`;
  const out = ['', '## Where OpenOrbia is listed', '',
    `${rows.length} listing pages checked (data/listed-on.json). ${by('dofollow').length} link with a followed link, ${by('nofollow').length} with "nofollow", ${by('none').length} no longer link, ${by('error').length} could not be read.`];
  if (by('none').length) out.push('', '### Link gone: ask for it back', '', ...by('none').map(line));
  if (by('nofollow').length) out.push('', '### Nofollow', '', ...by('nofollow').map(line));
  if (by('dofollow').length) out.push('', '### Followed', '', ...by('dofollow').map(line));
  if (by('error').length) out.push('', '<details><summary>Could not be read (' + by('error').length + ')</summary>', '', ...by('error').map(line), '', '</details>');
  return out.join('\n') + '\n';
}
