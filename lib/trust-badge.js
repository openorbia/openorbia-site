// /trust-badge/<slug>.svg: the OpenOrbia Transparency Badge (founder's request, 2026-12-26), a badge makers can put on their own site
// that shows only what OpenOrbia has verified about their tool today, and when that verification runs out. It changes by itself:
//
//   verified     "Verified free · OpenOrbia" and the marks the tool earns, e.g. "No card · No paid key · Open source", and
//                "valid to Mar 15": 92 days after the last check against the official docs
//   expired      once the last check is more than 92 days old: "Verification expired" (never a stale claim), until a re-check
//   not eligible a 404 for tools that don't meet the Verified Free standard (lib/verified-free.js), so the badge never shows on a tool
//                that hasn't earned it
//
// The evidence page is the tool's own OpenOrbia page, which the badge links to: it lists every fact with its official source and the
// check record. Marks come only from those facts. "Free API" is not a mark: OpenOrbia doesn't check API terms for every tool.
// Every text is escaped and the font is the system one, so the SVG loads nothing from outside.

import { esc } from './html.js';
import { toolBySlug } from '../public/assets/tools.js';
import { verifiedFree, MAX_AGE_DAYS } from './verified-free.js';

const SITE = 'https://www.openorbia.com';
const H = 56;
const FONT = 'system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif';
const THEMES = {
  dark: { bg: '#0b1020', line: '#3a4678', title: '#f1f4ff', sub: '#9fb2ff', ok: ['#33e08a', '#13b5d6'], off: ['#8a93b8', '#5a6390'] },
  light: { bg: '#ffffff', line: '#c9d1ea', title: '#0e1430', sub: '#4a5a9a', ok: ['#119a5c', '#0f8fb0'], off: ['#9aa2c2', '#6b7398'] },
};
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const short = iso => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${iso}T12:00:00Z`));

export const trustBadgeUrl = (slug, theme = 'dark') => `${SITE}/trust-badge/${encodeURIComponent(slug)}.svg${theme === 'light' ? '?theme=light' : ''}`;
export const evidenceUrl = slug => `${SITE}/tool/${encodeURIComponent(slug)}/`;

// The marks a tool's facts confirm (the Verified Free standard already requires no card and no required paid service)
export function trustMarks(tool) {
  const f = tool.facts || {};
  return [
    f.cardRequired === 'no' && 'No card',
    (f.paidDeps?.level || 'none') !== 'required' && 'No paid key',
    tool.badge === 'os' && 'Open source',
  ].filter(Boolean);
}

// tool + now -> { state: 'verified' | 'expired', title, sub } or null (not eligible: no badge)
export function trustState(tool, now = Date.now()) {
  if (!tool || tool.founder || tool.facts?.featureOnHomepage === false) return null;
  const v = verifiedFree(tool, now);
  const lapsed = v.failed.length === 1 && v.failed[0] === 'fresh' && ISO.test(tool.facts.lastChecked || '');
  if (lapsed) return { state: 'expired', title: 'OpenOrbia · Verification expired', sub: `Last checked ${short(tool.facts.lastChecked)}; re-check pending` };
  if (!v.ok) return null;
  return { state: 'verified', title: 'Verified free · OpenOrbia', sub: `${trustMarks(tool).join(' · ')} · valid to ${short(v.expires)}` };
}

export const trustWidth = s => Math.max(220, Math.ceil(56 + Math.max(s.title.length * 7.5, s.sub.length * 6.2) + 16));

export function trustBadgeSvg(s, theme = 'dark') {
  const t = THEMES[theme] || THEMES.dark;
  const [a, b] = s.state === 'verified' ? t.ok : t.off;
  const W = trustWidth(s);
  const tick = s.state === 'verified'
    ? '<path d="M21.5 28.5l4.5 4.5 9-10" fill="none" stroke="#06131f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    : '<path d="M28 21v8M28 34v.5" fill="none" stroke="#06131f" stroke-width="3" stroke-linecap="round"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="tt">
<title id="tt">${esc(`${s.title}, ${s.sub}`)}</title>
<defs><linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="14" fill="${t.bg}" stroke="${t.line}" stroke-width="1.5"/>
<circle cx="28" cy="28" r="14" fill="url(#tg)"/>${tick}
<text x="56" y="25" font-family="${FONT}" font-size="13.5" font-weight="700" fill="${t.title}">${esc(s.title)}</text>
<text x="56" y="42" font-family="${FONT}" font-size="11" fill="${t.sub}">${esc(s.sub)}</text>
</svg>
`;
}

export const trustAlt = 'OpenOrbia Transparency Badge: what OpenOrbia verified about this free AI tool, and until when';
export const trustSnippets = (slug, theme = 'dark') => ({
  html: `<a href="${evidenceUrl(slug)}"><img src="${trustBadgeUrl(slug, theme)}" alt="${esc(trustAlt)}" height="${H}"></a>`,
  markdown: `[![${trustAlt}](${trustBadgeUrl(slug, theme)})](${evidenceUrl(slug)})`,
});

const SVG_HEADERS = { 'content-type': 'image/svg+xml; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'access-control-allow-origin': '*' };
const missing = () => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });

export function trustBadgeResponse({ params, request, now = Date.now() }) {
  const m = /^([a-z0-9-]{1,64})\.svg$/.exec(String(params?.file ?? ''));
  if (!m) return missing();
  const s = trustState(toolBySlug(m[1]), now);
  if (!s) return missing();
  const theme = request && new URL(request.url).searchParams.get('theme') === 'light' ? 'light' : 'dark';
  return new Response(trustBadgeSvg(s, theme), { status: 200, headers: { ...SVG_HEADERS, 'cache-control': 'public, max-age=21600' } });
}

export { MAX_AGE_DAYS };
