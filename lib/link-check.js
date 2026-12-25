// Weekly dead-link watch (scripts/check-links.mjs, .github/workflows/link-watch.yml): every link to another website on the live
// pages, checked once a week. The weekly source check (lib/source-check.js) already re-reads the official pages behind the facts,
// and the tool check the GitHub repositories; this covers the rest: tool and launch websites, and the links in guides, alternatives
// pages and kits. It only reports. The pure parts are here, so test/link-check.test.js can check them without the network.

import { codeSpan, capReport } from './source-check.js';
export { capReport };

export const AGENT_TOKEN = 'OpenOrbiaLinkCheck';
export const USER_AGENT = `${AGENT_TOKEN}/1.0 (+https://www.openorbia.com/how-we-check/)`;
export const OWN_HOSTS = new Set(['openorbia.com', 'www.openorbia.com']);

// Sites that answer every automated request with a login wall or a bot check: a status from them says nothing about the link
export const NOT_CHECKED = ['linkedin.com', 'x.com', 'twitter.com', 'facebook.com', 'instagram.com', 'threads.net', 'tiktok.com', 'reddit.com', 'medium.com', 'producthunt.com', 'indiehackers.com', 'g2.com', 'capterra.com'];
export const notChecked = host => NOT_CHECKED.some(h => host === h || host.endsWith(`.${h}`));

// one pass, so "&amp;quot;" becomes "&quot;" and not '"'
const ENTITIES = { '&amp;': '&', '&#38;': '&', '&quot;': '"', '&#39;': "'" };
const decode = s => s.replace(/&(?:amp|#38|quot|#39);/g, e => ENTITIES[e]);

// The links to other websites in a page's HTML: <a href> only (not images or scripts, which come from this site), without the
// #fragment, http(s) only. One page can link the same address many times; it counts once.
export function externalLinks(html) {
  const out = new Set();
  for (const m of String(html).matchAll(/<a\b[^>]*?\shref\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
    const raw = decode((m[2] ?? m[3] ?? '').trim());
    let u;
    try { u = new URL(raw); } catch { continue; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
    if (OWN_HOSTS.has(u.hostname)) continue;
    u.hash = '';
    out.add(u.href);
  }
  return [...out];
}

// What an answer says about a link. dead: the page is gone (404, 410) or the site is (no such host, connection refused);
// unsure: the site would not say (bot checks, rate limits, server errors, timeouts), worth a look only if it repeats; ok: it works.
const DEAD_CODES = new Set(['ENOTFOUND', 'EAI_NONAME', 'ECONNREFUSED', 'ERR_TLS_CERT_ALTNAME_INVALID', 'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE']);
export function classify({ status = 0, code = '' } = {}) {
  if (status >= 200 && status < 400) return 'ok';
  if (status === 404 || status === 410) return 'dead';
  if (!status && DEAD_CODES.has(code)) return 'dead';
  return 'unsure';
}
// HEAD first (no body); servers that mishandle HEAD get a GET
export const retryWithGet = status => !status || status === 400 || status === 403 || status === 404 || status === 405 || status === 410 || status === 501 || status >= 500;

// A run where a big share of the links "died" at once is the runner's network, not the web: report nothing then
export const looksLikeNetworkTrouble = (dead, checked) => checked > 0 && dead >= 25 && dead / checked > 0.2;

// url -> pages that link to it, from [{ page, links }]
export function linkPages(pages) {
  const map = new Map();
  for (const { page, links } of pages) for (const l of links) { if (!map.has(l)) map.set(l, []); map.get(l).push(page); }
  return map;
}

// Markdown for the issue. results = [{ url, status: 'ok'|'dead'|'unsure'|'skipped', detail, pages }]
const SHOW_PAGES = 5;
const pagesOf = r => {
  const p = r.pages.map(x => new URL(x).pathname);
  return p.slice(0, SHOW_PAGES).map(x => `\`${x}\``).join(', ') + (p.length > SHOW_PAGES ? ` and ${p.length - SHOW_PAGES} more` : '');
};
export function buildReport(results, { date, pageCount }) {
  const by = s => results.filter(r => r.status === s).sort((a, b) => a.url.localeCompare(b.url));
  const dead = by('dead'), unsure = by('unsure'), skipped = by('skipped');
  const lines = [`# Dead-link watch, ${date}`, '',
    `${pageCount} pages read, ${results.length} links to other websites. ${dead.length} dead, ${unsure.length} could not be checked, ${by('ok').length} working, ${skipped.length} not checked (sites that block automated checks).`];
  if (dead.length) {
    lines.push('', '## Dead links', '', 'Gone (404 or 410) or the site no longer answers, twice, a few minutes apart. Fix the link in the listing or remove it.', '');
    for (const r of dead) lines.push(`- ${codeSpan(r.url)} (${codeSpan(r.detail)}) on ${pagesOf(r)}`);
  }
  if (unsure.length) {
    lines.push('', '<details><summary>Could not be checked this week (' + unsure.length + ')</summary>', '', 'Bot checks, rate limits, server errors or timeouts: usually fine in a browser. Look only if one stays here for weeks.', '');
    for (const r of unsure) lines.push(`- ${codeSpan(r.url)} (${codeSpan(r.detail)}) on ${pagesOf(r)}`);
    lines.push('', '</details>');
  }
  return lines.join('\n') + '\n';
}
