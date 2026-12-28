// GET /admin/: the shell of the admin dashboard. The data comes from /api/admin/ (lib/admin-api.js) through public/assets/admin.js;
// this page only draws the frame, and only for an authorized admin (lib/admin-auth.js), checked here on the server as well.

import { esc } from './html.js';
import { asset } from './asset-versions.js';
import { FONT_CSS, FONT_PRELOADS } from './fonts.js';
import { authorizeAdmin } from './admin-auth.js';
import { MARK } from './layout.js';
import { DEFAULT_DELTA } from './admin-api.js';

const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'same-origin' };

export const NAV = [
  ['today', 'Today'],
  ['adjust', 'Adjust votes'],
  ['overview', 'Overview'],
  ['week', 'Launch Week'],
  ['site', 'Site switches'],
  ['launches', 'Launches'],
  ['votes', 'Vote records'],
  ['analytics', 'Voting analytics'],
  ['submissions', 'Submissions'],
  ['claims', 'Maker claims'],
  ['help', 'Help messages'],
  ['feedback', 'Feedback notes'],
  ['searches', 'Searches not found'],
  ['shares', 'Maker sharing'],
  ['audit', 'Audit log'],
];

const ICONS = {
  today: '<path d="M12 2a10 10 0 110 20 10 10 0 010-20zm0 2a8 8 0 100 16 8 8 0 000-16zm1 3v5.4l3.5 2.1-1 1.7L11 13.5V7z"/>',
  week: '<path d="M7 2h2v2h6V2h2v2h3a1 1 0 011 1v15a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1h3zm12 8H5v9h14zM7 12h4v4H7z"/>',
  site: '<path d="M7 7a5 5 0 000 10h10a5 5 0 000-10zm10 2a3 3 0 110 6 3 3 0 010-6z"/>',
  overview: '<path d="M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z"/>',
  launches: '<path d="M12 2c3 2 5 6 5 10l-2 4H9l-2-4c0-4 2-8 5-10zm0 6a2 2 0 100 4 2 2 0 000-4zM7 18h10l-2 4H9z"/>',
  votes: '<path d="M4 4h16v2H4zm0 5h16v2H4zm0 5h10v2H4zm0 5h10v2H4z"/>',
  analytics: '<path d="M4 20V10h3v10zm6.5 0V4h3v16zM17 20v-7h3v7z"/>',
  adjust: '<path d="M3 17v2h6v-2zm0-12v2h10V5zm10 16v-2h8v-2h-8v-2h-2v6zM7 9v2H3v2h4v2h2V9zm14 4v-2H11v2zm-6-4h2V7h4V5h-4V3h-2z"/>',
  searches: '<path d="M10 2a8 8 0 016.3 12.9l5.4 5.4-1.4 1.4-5.4-5.4A8 8 0 1110 2zm0 2a6 6 0 100 12 6 6 0 000-12zm-1 2h2v5H9zm0 6h2v2H9z"/>',
  shares: '<path d="M18 16a3 3 0 00-2.4 1.2l-6.7-3.4a3 3 0 000-1.6l6.7-3.4A3 3 0 1015 7a3 3 0 00.1.8L8.4 11.2a3 3 0 100 1.6l6.7 3.4A3 3 0 1018 16z"/>',
  feedback: '<path d="M4 3h16a1 1 0 011 1v12a1 1 0 01-1 1H8l-5 4V4a1 1 0 011-1zm3 5v2h10V8zm0 4v2h7v-2z"/>',
  help: '<path d="M20 2H4a2 2 0 00-2 2v18l4-4h14a2 2 0 002-2V4a2 2 0 00-2-2zm-7 12h-2v-2h2v2zm1.6-5.2-.9.9c-.7.7-.7 1.1-.7 2.3h-2v-.5c0-1 .4-1.8 1.1-2.5l1.2-1.2c.4-.4.6-.9.6-1.4 0-1.1-.9-2-2-2s-2 .9-2 2H8a4 4 0 118 0c0 .9-.4 1.7-1.4 2.4z"/>',
  claims: '<path d="M12 1 3 5v6c0 5.6 3.8 10.7 9 12 5.2-1.3 9-6.4 9-12V5l-9-4zm-2 16-4-4 1.4-1.4 2.6 2.6 6.6-6.6L18 9l-8 8z"/>',
  submissions: '<path d="M19 3h-4.2A3 3 0 0012 1a3 3 0 00-2.8 2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2zm-7 0a1 1 0 110 2 1 1 0 010-2zm-2 14l-4-4 1.4-1.4L10 14.2l6.6-6.6L18 9z"/>',
  audit: '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zm-1 7V3.5L18.5 9zM8 13h8v2H8zm0 4h8v2H8z"/>',
};
const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="currentColor">${ICONS[key]}</svg>`;

function shell({ title, body, scripts = true }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${FONT_PRELOADS}
<style>${FONT_CSS}</style>
<link rel="stylesheet" href="${asset('admin.css')}">
${scripts ? `<script src="${asset('admin.js')}" defer></script>\n` : ''}</head>
<body>
${body}
</body>
</html>
`;
}

export function renderAdmin({ email }) {
  const nav = NAV.map(([key, label]) => `<li><a href="#${key}" data-nav="${key}">${icon(key)}<span>${esc(label)}</span></a></li>`).join('\n      ');
  return shell({
    title: 'Admin | OpenOrbia',
    body: `<div class="adm" id="adm" data-default-delta="${DEFAULT_DELTA}">
  <aside class="adm-side" id="adm-side" aria-label="Admin navigation">
    <a class="adm-brand" href="#adjust">${MARK.replace('width="96" height="96"', 'width="28" height="28"')}<span>OpenOrbia <em>Admin</em></span></a>
    <nav><ul>
      ${nav}
    </ul></nav>
    <p class="adm-side-foot"><a href="/" rel="noopener">View the site</a></p>
  </aside>
  <div class="adm-main">
    <header class="adm-top">
      <button class="adm-burger" id="adm-burger" type="button" aria-controls="adm-side" aria-expanded="false" aria-label="Menu"><span></span></button>
      <h1 id="adm-title">Adjust votes</h1>
      <div class="adm-top-right">
        <button class="adm-btn ghost" id="adm-theme" type="button" aria-label="Switch theme">Theme</button>
        <span class="adm-user" title="Signed in through Cloudflare Access">${esc(email)}</span>
      </div>
    </header>
    <main id="adm-view" class="adm-view" tabindex="-1" aria-live="polite"><div class="adm-loading">Loading…</div></main>
  </div>
</div>`,
  });
}

const MESSAGES = {
  401: ['Sign in required', 'This area is for the OpenOrbia team. Sign in with Cloudflare Access to continue.', 'Access locked'],
  403: ['Not an admin', 'This account is not allowed to use the OpenOrbia admin area.', 'Access denied'],
  503: ['Admin area not set up', 'The admin settings are missing on this deployment (see README.md, Admin dashboard).', 'Offline'],
};

// The page for anyone who isn't let in: a glass card in front of an orbit, in the site's colors. CSS only (admin.css .adm-gate);
// the orbit stands still for people who ask for reduced motion.
// reason: the code from lib/admin-auth.js. 'not_signed_in' on the live site means Cloudflare Access never saw the request (it
// would have sent the visitor to its sign-in first), so a Sign in button would only reload this page: say so instead.
const NOT_COVERED = ['Sign-in isn’t switched on yet', 'This address isn’t behind Cloudflare Access yet, so there’s no way to sign in here. The site owner needs to add it to Cloudflare Access (README.md, Admin dashboard).', 'Sign-in off'];
const EXPIRED = ['Sign in again', 'Your sign-in has expired or couldn’t be checked. Sign in with Cloudflare Access to continue.', 'Session expired'];
export function renderDenied(status, reason = '') {
  const code = MESSAGES[status] ? status : 403;
  const [h, p, chip] = reason === 'not_signed_in' ? NOT_COVERED : reason === 'bad_token' ? EXPIRED : MESSAGES[code];
  const signIn = code === 401 && reason !== 'not_signed_in';
  const orbit = `<svg class="gate-orbit" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="gp" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#b9f6ff"/><stop offset=".45" stop-color="#7c8cff"/><stop offset="1" stop-color="#3b1c8f"/></radialGradient>
    <linearGradient id="gr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cf3ff"/><stop offset="1" stop-color="#b06bff"/></linearGradient>
  </defs>
  <g class="gate-ring gate-ring-a"><ellipse cx="200" cy="200" rx="185" ry="70" fill="none" stroke="url(#gr)" stroke-width="1.2" stroke-dasharray="2 7" opacity=".55"/><circle cx="385" cy="200" r="5" fill="#7cf3ff"/></g>
  <g class="gate-ring gate-ring-b"><ellipse cx="200" cy="200" rx="140" ry="140" fill="none" stroke="url(#gr)" stroke-width="1" opacity=".28"/><circle cx="200" cy="60" r="3.5" fill="#ffd36b"/></g>
  <circle cx="200" cy="200" r="58" fill="url(#gp)"/>
  <ellipse cx="200" cy="200" rx="92" ry="22" fill="none" stroke="url(#gr)" stroke-width="2.4" transform="rotate(-18 200 200)" opacity=".9"/>
</svg>`;
  const lock = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor"><path d="M12 2a5 5 0 00-5 5v3H6a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2v-8a2 2 0 00-2-2h-1V7a5 5 0 00-5-5zm-3 8V7a3 3 0 016 0v3z"/></svg>';
  return shell({ title: `${h} | OpenOrbia`, scripts: false, body: `<main class="adm-gate">
  <div class="gate-stars" aria-hidden="true"></div>
  <div class="gate-stage">
    ${orbit}
    <section class="gate-card" aria-labelledby="gate-h">
      <a class="gate-brand" href="/"><img src="/favicon.svg" alt="" width="26" height="26"><span>Open<em>Orbia</em></span> <b>Mission control</b></a>
      <span class="gate-chip">${lock}${esc(chip)}</span>
      <h1 id="gate-h">${esc(h)}</h1>
      <p>${esc(p)}</p>
      <div class="gate-actions">${signIn ? '<a class="gate-btn" href="/admin/">Sign in</a>' : ''}<a class="gate-link" href="/">Back to openorbia.com</a></div>
      <p class="gate-code" aria-hidden="true">ERR ${code} · SECURE CHANNEL</p>
    </section>
  </div>
</main>` });
}

export async function adminPageResponse({ request, env, now = Date.now(), fetcher }) {
  const auth = await authorizeAdmin(request, env, { now, ...(fetcher ? { fetcher } : {}) });
  if (!auth.ok) return new Response(renderDenied(auth.status, auth.code), { status: auth.status, headers: HEADERS });
  return new Response(renderAdmin({ email: auth.email }), { status: 200, headers: HEADERS });
}
