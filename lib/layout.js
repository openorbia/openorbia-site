// The page shell shared by the server-rendered launch pages: same head, header, logo and footer as the rest of the site.

import { esc } from './html.js';
import { helpOn, helpBubble } from './help-bubble.js';
import { footerHtml } from './footer.js';
import { headerHtml } from './header.js';
import { asset } from './asset-versions.js';
import { crumbTrail, crumbsHtml } from './crumbs.js';
import { FONT_PRELOADS } from './fonts.js';
import { FIRST_LAUNCH_WEEK } from './site.js';
import { launchMetaContent, opensText, VOTING_ZONE } from './voting-window.js';

const SITE = 'https://www.openorbia.com';

export const MARK = '<svg class="mark" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="96" height="96"><defs><linearGradient id="m0P" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fa6ff"/><stop offset=".55" stop-color="#5b7cff"/><stop offset="1" stop-color="#7a4dff"/></linearGradient><linearGradient id="m0R" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9f0ff"/><stop offset="1" stop-color="#7fe7ff"/></linearGradient><radialGradient id="m0S"><stop offset="0" stop-color="#fff6c2"/><stop offset=".6" stop-color="#ffd84d"/><stop offset="1" stop-color="#ffb21f"/></radialGradient><filter id="m0G" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter></defs><circle cx="58" cy="64" r="27" fill="#5b7cff" opacity=".55" filter="url(#m0G)"/><circle cx="98" cy="25" r="11" fill="#ffd84d" opacity=".7" filter="url(#m0G)"/><g transform="translate(58 64) rotate(-24)"><path d="M-52 0 A52 17 0 0 1 52 0" fill="none" stroke="url(#m0R)" stroke-width="6" stroke-linecap="round" stroke-dasharray="86 200"/><circle r="25" fill="url(#m0P)"/><path d="M-17 -15 A25 25 0 0 1 12 -22" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/><path d="M-52 0 A52 17 0 0 0 52 0" fill="none" stroke="url(#m0R)" stroke-width="6" stroke-linecap="round"/></g><path d="M85 39 L91 33" stroke="#ffd84d" stroke-opacity=".75" stroke-width="2.5" stroke-linecap="round"/><circle cx="98" cy="25" r="8" fill="url(#m0S)"/></svg>';

// Structured data as a JSON-LD data block. JSON.stringify escapes quotes; "<" is escaped too, so no text in it can close the tag.
// The policy forbids inline scripts, but a JSON-LD block is data that never runs, so it is allowed (test/security-headers.test.js).
export const jsonLdTag = data => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n`;

// The launch curtain (public/assets/launch-lock.js): the launch instant, and the script that shows the countdown until then. In
// <head> without defer, so a page is never shown unlocked first. The static pages carry the same block (build:home writes it).
// All three come from lib/voting-window.js: the opening instant, its wording ("12:00 AM Central") for the curtain's text, and the
// launch clock's IANA zone, so the browser scripts read dates on the same clock without naming a zone themselves.
export const launchLockHead = () => `<meta name="openorbia-launch" content="${launchMetaContent(FIRST_LAUNCH_WEEK.date)}">
<meta name="openorbia-launch-time" content="${esc(opensText(FIRST_LAUNCH_WEEK.date))}">
<meta name="openorbia-launch-zone" content="${esc(VOTING_ZONE)}">
<script src="${asset('launch-lock.js')}"></script>
`;

// So feed readers find the feeds (lib/feeds.js) from any server-rendered page
export const FEED_LINKS = `<link rel="alternate" type="application/atom+xml" title="OpenOrbia Launch Week" href="/feeds/launches.xml">
<link rel="alternate" type="application/feed+json" title="OpenOrbia Launch Week" href="/feeds/launches.json">
<link rel="alternate" type="application/atom+xml" title="OpenOrbia free AI tools" href="/feeds/tools.xml">
`;

// -> a full HTML document string. `body` is trusted markup built with esc(); everything else is escaped here.
// canonical: the path search engines should index instead of `path` (default: `path` itself)
export function layout({ title, description, path, canonical = path, image = `${SITE}/og-image.png`, imageAlt = 'OpenOrbia: free AI tools, checked against official docs', body, noindex = false, jsonLd = null, modules = [] }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${launchLockHead()}<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(SITE + canonical)}">
${noindex ? '<meta name="robots" content="noindex">\n' : ''}<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${FEED_LINKS}<meta name="theme-color" content="#05070f">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(SITE + canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta property="og:site_name" content="OpenOrbia">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
${jsonLd ? [].concat(jsonLd).filter(Boolean).map(jsonLdTag).join('') : ''}${FONT_PRELOADS}
<link rel="stylesheet" href="${asset('launch.css')}">
<link rel="stylesheet" href="${asset('theme-light.css')}">
<script src="${asset('theme.js')}"></script>
</head>
<body>
<!--email_off-->
<a class="skip" href="#main">Skip to content</a>
${headerHtml(MARK)}

<main class="wrap" id="main" tabindex="-1">
${body.includes('class="crumbs"') ? '' : crumbsHtml(crumbTrail(path))}${body}
</main>

${footerHtml(new Date().getFullYear())}
${helpOn(path) ? `${helpBubble()}
` : ''}<script src="${asset('nav.js')}" defer></script>
<script src="${asset('launch.js')}" defer></script>
<script src="${asset('click-beacon.js')}" defer></script>
${modules.map(m => `<script type="module" src="${asset(m)}"></script>
`).join('')}<!--/email_off-->
</body>
</html>
`;
}
