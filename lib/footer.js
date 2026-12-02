// The footer shared by every page. The server-rendered pages get it from layout.js; the static pages (public/index.html, public/404.html,
// public/launch-list/index.html) carry a copy with <span id="yr">2026</span> for the year, and test/footer.test.js fails when a copy drifts.
// FOOTER_CSS is the same block in public/assets/launch.css and in the inline styles of the homepage and the Launch List.

// The address for questions, ideas and anything that is not a launch or a correction (those go to launch@openorbia.com)
import { CATEGORY_PAGES, AUDIENCE_LINKS, SETUP_LINKS, MORE_TOOL_LINKS, LAUNCH_LINKS, DATA_LINKS, MAKER_LINKS, MAKER_TOOL_LINKS } from './nav-links.js';

export const CONTACT_EMAIL = 'hello@openorbia.com';

export const SOCIAL = {
  x: { href: 'https://x.com/OpenOrbia', label: 'OpenOrbia on X' },
  linkedin: { href: 'https://www.linkedin.com/company/openorbia', label: 'OpenOrbia on LinkedIn' },
  github: { href: 'https://github.com/openorbia', label: 'OpenOrbia on GitHub' },   // the organization page (was the site repo until 2026-11-19)
};

// Community: GitHub Discussions on the site's repository (turned on 2026-11-04). Q&A is for install help (a reply can be marked as
// the answer); Show and tell is for sharing a free setup. Posts are public and need a GitHub account.
const DISCUSSIONS = 'https://github.com/openorbia/openorbia-site/discussions';
export const COMMUNITY = { href: DISCUSSIONS, qa: `${DISCUSSIONS}/categories/q-a`, setups: `${DISCUSSIONS}/categories/show-and-tell` };
// Off since 2026-12-01: the repository is private, so Discussions answer 404 to visitors (found by an outside audit). While this is
// false no page links to Community: the footer, About, Contact, Privacy and the tool and launch pages leave it out or point to
// /contact/ instead. Set it to true once the Discussions are public again.
export const COMMUNITY_OPEN = false;

// The founder, named on the About page only. (The footer credit "Founded by Khaja Syed" was removed 2026-11-30 at the founder's request.)
export const FOUNDER = { name: 'Khaja Syed', href: 'https://www.linkedin.com/in/khaja-syed-185a03234' };
// The bottom bar's middle links: the privacy page, how to report a security problem, and how to reach us
export const SECURITY_POLICY = '/security/';

const X_ICON = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="22" height="22"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
const GITHUB_ICON = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="22" height="22"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56 0-.27-.01-1-.02-1.96-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.59.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg>';
const LINKEDIN_ICON = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="22" height="22"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z"/></svg>';

// The site map above the bottom row: what the free tools on the Launch List help with, by kind of work, each a
// Launch List search or filter (test/footer.test.js checks every one finds tools), then the setup filters and OpenOrbia's own
// pages. No tool names: a category stays right when the list changes. Add a category here once a tool for it is listed.
export const CATEGORY_LINKS = {
  Productivity: [['AI chat assistants', 'chat'], ['Knowledge bases', 'documents'], ['Meeting notes', 'meeting'], ['Email & inbox', 'inbox'], ['AI search', 'search the web'], ['Social media', 'social media'], ['Images & art', 'images'], ['Transcription', 'transcri']],
  'Automation & AI': [['Workflow automation', 'automat'], ['AI agents', 'agents'], ['Chatbots & AI apps', 'chatbot']],
  Careers: [['Resumes & CVs', 'resume'], ['Cover letters', 'cover letter'], ['Job search & tracking', 'applications'], ['Interview practice', 'interview'], ['LinkedIn profile', 'LinkedIn']],
  Security: [['AI red teaming', 'red-team'], ['Jailbreak testing', 'jailbreak'], ['AI guardrails', 'guardrails'], ['Penetration testing', 'pentest'], ['SOC & alert triage', 'triage'], ['Security automation', 'SOAR'], ['Threat detection', 'threats'], ['CTF practice', 'capture-the-flag']],
};
const search = q => `/launch-list/?q=${encodeURIComponent(q).replace(/%20/g, '+')}`;

// The four kinds of work head their columns with a link to their category page, the same pages as the header's Tools menu
const categoryHeading = name => CATEGORY_PAGES.find(([, label]) => label === name.replace(/&/g, '&amp;'));

// `heading` is text, or [href, text] for a heading that links to its page
const col = (heading, links) => `<div class="sf-col"><p class="sf-h">${Array.isArray(heading) ? `<a href="${heading[0]}">${heading[1]}</a>` : heading}</p><ul>${links.map(([href, label, cls]) =>
  `<li><a${cls ? ` class="${cls}"` : ''} href="${href}">${label}</a></li>`).join('')}</ul></div>`;

// The one-line row of popular pages that is always visible; every other link sits in the "All site links" fold below it (still in the page
// for search engines and keyboard users, just not shown until opened).
const QUICK_LINKS = [['/category/productivity/', 'Productivity'], ['/category/automation-and-ai/', 'Automation &amp; AI'], ['/category/careers/', 'Careers'], ['/category/security/', 'Security'],
  ['/compare/', 'Compare'], ['/launches/', 'Launches'], ['/makers/', 'For makers'], ['/about/', 'About'], ['/faq/', 'FAQ'], ['/#join', 'Newsletter']];   // About and Newsletter visible since 2026-12-01 (review)

const siteMap = () => `<div class="sf-top">
  <div class="sf-about"><a class="brand sf-word" href="/" aria-label="OpenOrbia home">Open<span class="grad">Orbia</span></a><p>Free AI tools: open source, or a real free plan with no trial and no card to sign up. Any paid service a tool needs is shown up front. Checked against their official docs. New launches every Monday, free to enter, no paid placement.</p><p class="sf-contact">Questions? <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p></div>
  <nav class="sf-quick" aria-label="Popular pages">${QUICK_LINKS.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}</nav>
  <details class="sf-more"><summary>All site links</summary>
  <nav class="sf-map" aria-label="Site map">
    ${Object.entries(CATEGORY_LINKS).map(([heading, items]) => col(categoryHeading(heading), items.map(([label, q]) => [search(q), label.replace(/&/g, '&amp;')]))).join('\n    ')}
    ${col('Tools', [...AUDIENCE_LINKS, ...SETUP_LINKS, ...MORE_TOOL_LINKS, ['/launch-list/', 'All tools →', 'sf-all']])}
    ${col('Launches', [...LAUNCH_LINKS, ...DATA_LINKS])}
    ${col('Makers', [...MAKER_LINKS, ...MAKER_TOOL_LINKS])}
    ${col('Help', [['/about/', 'About OpenOrbia'], ['/request/', 'Find my free setup'], ['/faq/', 'FAQ'], ...(COMMUNITY_OPEN ? [[COMMUNITY.href, 'Community']] : []), ['/contact/', 'Contact us']])}
  </nav>
  </details>
</div>`;

// `year` is markup: the number itself on the server, or <span id="yr">2026</span> on the static pages
export const footerHtml = year => `<footer><div class="wrap">
${siteMap()}
<div class="sf">
  <div class="sf-l"><span>© ${year} OpenOrbia. All rights reserved. No ads. No paid placement. No affiliate links.</span></div>
  <nav class="sf-m" aria-label="Footer"><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="/terms/#refunds">Refunds</a><a href="${SECURITY_POLICY}">Security</a><a href="/contact/">Contact</a></nav>
  <div class="sf-r"><a href="${SOCIAL.x.href}" aria-label="${SOCIAL.x.label}" rel="me noopener" target="_blank">${X_ICON}</a><a href="${SOCIAL.linkedin.href}" aria-label="${SOCIAL.linkedin.label}" rel="me noopener" target="_blank">${LINKEDIN_ICON}</a><a href="${SOCIAL.github.href}" aria-label="${SOCIAL.github.label}" rel="me noopener" target="_blank">${GITHUB_ICON}</a></div>
</div>
</div></footer>`;

export const FOOTER_CSS = [
  'footer{border-top:1px solid var(--line);color:var(--muted);font-size:13.5px;padding-block:22px calc(22px + env(safe-area-inset-bottom));margin-top:20px}',
  '.sf-top{display:grid;gap:14px;padding-block:18px 20px;border-bottom:1px solid rgba(143,166,255,.28);margin-bottom:16px}',
  '.sf-about{display:flex;flex-wrap:wrap;gap:8px 28px;align-items:baseline}',
  '.sf-word{justify-self:start;gap:0}',
  '.sf-about p{margin:0;font-size:14px;line-height:1.55;max-width:62ch}',
  '.sf-contact{margin-left:auto!important}',
  '.sf-contact a{color:var(--blue-l);text-decoration:none}',
  '.sf-contact a:hover{text-decoration:underline}',
  // the always-visible row of popular pages, then the fold that holds the rest of the site map
  '.sf-quick{display:flex;flex-wrap:wrap;gap:6px 8px}',
  '.sf-quick a{display:inline-flex;align-items:center;min-height:36px;padding:0 14px;border:1px solid var(--line);border-radius:999px;color:#c9d2ee;text-decoration:none;font-size:14px}',
  '.sf-quick a:hover,.sf-quick a:focus-visible{color:var(--ink);border-color:rgba(143,166,255,.5)}',
  '.sf-more>summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:8px;min-height:36px;color:var(--blue-l);font:600 13.5px var(--body)}',
  '.sf-more>summary::-webkit-details-marker{display:none}',
  '.sf-more>summary::after{content:"▾";transition:transform .2s}',
  '.sf-more[open]>summary::after{transform:rotate(180deg)}',
  '.sf-more .sf-map{margin-top:16px}',
  // four columns: the four kinds of work on the first row, then Tools, Launches, Makers and Help (the header's menus, in the same order)
  '.sf-map{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:28px 28px}',
  '.sf-col{min-width:0}',
  '.sf-h{margin:0 0 10px;font:500 11.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--blue-l)}',
  '.sf-col ul{list-style:none;margin:0;padding:0;display:grid;gap:2px}',
  '.sf-col a{display:inline-block;padding-block:5px;color:#c9d2ee;text-decoration:none;font-size:14px;line-height:1.3}',
  '.sf-col a:hover{color:var(--ink)}',
  '.sf-col a.sf-all{color:var(--blue-l)}',
  '.sf-h a{color:inherit;text-decoration:none}',
  '.sf-h a:hover,.sf-h a:focus-visible{color:var(--ink);text-decoration:underline;text-underline-offset:3px}',
  '@media (max-width:980px){.sf-contact{margin-left:0!important}}',
  '@media (max-width:600px){.sf-map{grid-template-columns:repeat(2,minmax(0,1fr))}.sf-col a{padding-block:8px}}',
  '.sf{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px 28px;align-items:center}',
  '.sf a{color:var(--muted);text-decoration:none;transition:color .15s}',
  // hover and keyboard focus: text links turn bright and underline, icons take the brand blue
  '.sf a:hover,.sf a:focus-visible{color:var(--ink)}',
  '.sf-m a:hover,.sf-l a:hover,.sf-m a:focus-visible,.sf-l a:focus-visible{text-decoration:underline;text-underline-offset:3px}',
  '.sf-r a:hover,.sf-r a:focus-visible{color:var(--blue-l)}',
  '.sf a:focus-visible{outline:2px solid var(--blue-l);outline-offset:3px;border-radius:6px}',
  '@media (prefers-reduced-motion:reduce){.sf a{transition:none}}',
  '.sf-l{display:grid;gap:2px;justify-items:start;white-space:nowrap;line-height:1.5}',
  '.sf-m{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:2px 0}',
  '.sf-m a+a::before{content:"·";margin-inline:12px;color:var(--muted);opacity:.7}',
  '.sf-m a,.sf-l a{display:inline-flex;align-items:center;min-height:32px}',
  '.sf-r{display:flex;justify-content:flex-end;gap:6px}',
  '.sf-r a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px}',
  '.sf svg{width:22px;height:22px;fill:currentColor;flex:none}',
  '@media (max-width:820px){.sf{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center}.sf-l{justify-items:center;white-space:normal}.sf-r{justify-content:center}}',
].join('\n');
