// Embeddable widget for blogs: /embed/<audience>/ is a small page other sites may show in an <iframe>, listing the most-starred free
// AI tools for one audience (biz, job, sec) with their free tier and card fact, each linking to its OpenOrbia page. /embed/ explains
// how to add it and gives the snippet, with a plain link next to the iframe so the host page links to OpenOrbia directly.
//
// Only the three widget pages can be framed (embedHeaders below); every other page, /embed/ included, keeps frame-ancestors 'none'.
// The widget runs no script and sets no cookie. The order is GitHub stars (data/stars.json, the tools' own count on GitHub, dated),
// and only tools the homepage may feature are listed (canFeature: never a founder tool, never one kept off the homepage).

import { esc } from './html.js';
import { layout } from './layout.js';
import { CSP, onRequest as securityHeaders } from './security-headers.js';
import { TOOLS, CATEGORIES, canFeature } from '../public/assets/tools.js';
import { factRows, formatChecked } from '../public/assets/facts.js';
import STARS from '../data/stars.json' with { type: 'json' };
import { trustSnippets, MAX_AGE_DAYS } from './trust-badge.js';

const SITE = 'https://www.openorbia.com';
export const EMBED_COUNT = 5;
export const AUDIENCES = Object.keys(CATEGORIES);   // biz, job, sec
export const WIDGET_PATH = /^\/embed\/(biz|job|sec)\/?$/;
const AUDIENCE_TEXT = { biz: 'small businesses', job: 'job seekers', sec: 'security teams' };
export const embedUrl = a => `${SITE}/embed/${a}/`;
export const listUrl = a => `${SITE}/tools/?for=${a}`;

// The tools a widget shows: featurable tools for the audience, most GitHub stars first (tools without a count go last, by name)
export function embedTools(audience, stars = STARS.stars || {}) {
  const n = t => (Number.isInteger(stars[t.repo]) ? stars[t.repo] : -1);
  return TOOLS.filter(t => t.category === audience && canFeature(t))
    .sort((a, b) => (n(b) - n(a)) || a.name.localeCompare(b.name))
    .slice(0, EMBED_COUNT);
}

export const snippet = a => `<iframe src="${embedUrl(a)}" title="Free AI tools for ${AUDIENCE_TEXT[a]}, from OpenOrbia" width="100%" height="560" style="border:0;max-width:480px" loading="lazy"></iframe>
<p><a href="${listUrl(a)}">Free AI tools for ${AUDIENCE_TEXT[a]}</a>, checked by OpenOrbia</p>`;

// The widget page: self-contained (no site header, no script), light or dark from the reader's setting, every link in a new tab
export function renderWidget(audience) {
  const items = embedTools(audience).map(t => {
    const f = Object.fromEntries(factRows(t.facts).map(r => [r.key, r.value]));
    return `<li><a href="${SITE}/tool/${esc(t.slug)}/" target="_blank" rel="noopener"><b>${esc(t.name)}</b><span>${esc(t.description)}</span><small>Free: ${esc(f.freeTier || 'Not confirmed')} · Card: ${esc(f.cardRequired || 'Not confirmed')}</small></a></li>`;
  }).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Free AI tools for ${esc(AUDIENCE_TEXT[audience])} | OpenOrbia</title>
<link rel="canonical" href="${esc(listUrl(audience))}">
<style>
:root{--bg:#ffffff;--ink:#14182b;--muted:#5b6382;--line:#e2e6f3;--accent:#4258d8}
@media (prefers-color-scheme:dark){:root{--bg:#0b1020;--ink:#eef2ff;--muted:#9aa6c8;--line:rgba(143,166,255,.2);--accent:#8fa6ff}}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.w{padding:14px 16px}h1{font-size:16px;margin:0 0 2px}.sub{margin:0 0 10px;color:var(--muted);font-size:13px}
ol{list-style:none;margin:0;padding:0;display:grid;gap:8px}
li a{display:grid;gap:2px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;color:inherit;text-decoration:none;min-width:0}
li a:hover,li a:focus-visible{border-color:var(--accent);outline:none}
li b{font-size:15px}li span{color:var(--muted);font-size:13.5px;overflow-wrap:anywhere}li small{font-size:12.5px;color:var(--muted);overflow-wrap:anywhere}
.more{margin:10px 0 0;font-size:13px}.more a{color:var(--accent)}
</style>
</head>
<body>
<div class="w">
<h1>Free AI tools for ${esc(AUDIENCE_TEXT[audience])}</h1>
<p class="sub">Most GitHub stars, checked against each tool's docs by OpenOrbia</p>
<ol>${items}</ol>
<p class="more"><a href="${esc(listUrl(audience))}" target="_blank" rel="noopener">See all on OpenOrbia →</a> · stars counted ${esc(formatChecked(STARS.checked) || 'on GitHub')}</p>
</div>
</body>
</html>
`;
}

export const makerBadge = slug => `<a href="${SITE}/tool/${slug}/"><img src="${SITE}/badge/verified-free.svg" alt="Verified Free on OpenOrbia" width="220" height="48"></a>`;

export function renderEmbedIndex() {
  const blocks = AUDIENCES.map(a => `<section class="about embed-aud" aria-labelledby="em-${a}-h">
  <h2 id="em-${a}-h">For ${esc(AUDIENCE_TEXT[a])}</h2>
  <p>Shows ${embedTools(a).map(t => esc(t.name)).join(', ')}. <a href="/embed/${a}/" target="_blank" rel="noopener">Preview ↗</a></p>
  <pre class="api-sample" tabindex="0" aria-label="Embed code for ${esc(AUDIENCE_TEXT[a])}"><code>${esc(snippet(a))}</code></pre>
  <p><button class="copy" type="button" data-copy="${esc(snippet(a))}" data-copied="Copied">Copy code</button></p>
</section>`).join('\n');
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Free for any site</span>
  <h1>Add free AI tools to <em>your blog</em></h1>
  <p>Paste one snippet to show your readers the most-starred free AI tools for small businesses, job seekers or security teams, with what is free and whether a card is needed. Facts come from OpenOrbia's checks against each tool's docs, and the list updates when we recheck.</p>
  <p class="cat-how">The widget runs no script, sets no cookie and tracks nobody. Every tool links to its OpenOrbia page.</p>
</section>
<p class="tool-note">Writing about free AI tools? You can also <a href="/research/#embed-stats">embed a live research statistic</a>, such as how many tools need a card.</p>
<p class="embed-tabs"><a class="btn ghost" href="#blog">Blog widget</a> <a class="btn ghost" href="#trust-badge">For makers: Transparency Badge</a> <a class="btn ghost" href="#maker-badge">Verified Free badge</a></p>
<div id="blog">
${blocks}
</div>
<section class="about embed-aud" id="trust-badge" aria-labelledby="tb-h">
  <h2 id="tb-h">For makers: the Transparency Badge</h2>
  <p>Shows what OpenOrbia has verified about your tool today, such as "No card · No paid key · Open source", and until when. It updates by itself: each verification lasts ${MAX_AGE_DAYS} days from our last check against your official docs, and if it lapses the badge says "Verification expired" instead of making a stale claim. It links to your tool page, the public evidence: every fact with its official source. Only for tools that meet the <a href="/verified-free/">Verified Free</a> standard; nobody can pay for it.</p>
  <p>Replace <code>your-tool</code> with the last part of your OpenOrbia tool page address. For a light background, add <code>?theme=light</code> to the image address.</p>
  <p><img src="/trust-badge/ollama.svg" alt="Example: the Transparency Badge for Ollama" height="56" style="max-width:100%;height:auto"></p>
  <pre class="api-sample" tabindex="0" aria-label="Transparency Badge code"><code>${esc(trustSnippets('your-tool').html)}</code></pre>
  <p><button class="copy" type="button" data-copy="${esc(trustSnippets('your-tool').html)}" data-copied="Copied">Copy code</button></p>
</section>
<section class="about embed-aud" id="maker-badge" aria-labelledby="mb-h">
  <h2 id="mb-h">For makers: Verified Free badge</h2>
  <p>For tools on the <a href="/verified-free/">Verified Free</a> list only. Replace <code>your-tool</code> with the last part of your OpenOrbia tool page address. The badge links to that page, which shows the current status.</p>
  <p><img src="/badge/verified-free.svg" alt="Verified Free on OpenOrbia" width="220" height="48"></p>
  <pre class="api-sample" tabindex="0" aria-label="Badge code"><code>${esc(makerBadge('your-tool'))}</code></pre>
  <p><button class="copy" type="button" data-copy="${esc(makerBadge('your-tool'))}" data-copied="Copied">Copy code</button></p>
</section>
<p class="tool-note">Order: GitHub stars, the tools' own count on GitHub (${esc(formatChecked(STARS.checked) || 'date not recorded')}). Tools built by OpenOrbia's founder are never in the widget. Want the data instead? Use the <a href="/developers/">free JSON API</a>.</p>`;
  return layout({
    title: 'Embed free AI tools on your blog | OpenOrbia',
    description: 'A free widget for blogs: the most-starred free AI tools for small businesses, job seekers or security teams, with free tier and card facts.',
    path: '/embed/',
    body,
  });
}

const HTML = { 'content-type': 'text/html; charset=utf-8' };

export function embedResponse({ params }) {
  const a = String(params?.audience ?? '').replace(/\/+$/, '');
  if (!AUDIENCES.includes(a)) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  return new Response(renderWidget(a), { status: 200, headers: { ...HTML, 'cache-control': 'public, max-age=3600' } });
}

export const embedIndexResponse = () => new Response(renderEmbedIndex(), { status: 200, headers: { ...HTML, 'cache-control': 'public, max-age=300' } });

// The widget's own Content Security Policy: the site's policy, except that any site may frame it. Nothing else is relaxed.
export const EMBED_CSP = CSP.replace("frame-ancestors 'none'", 'frame-ancestors *');

// Middleware for /embed/: the usual headers on everything; on the three widget pages only, the framing rules are opened
export async function embedHeaders(ctx) {
  const res = await securityHeaders(ctx);
  if (!WIDGET_PATH.test(new URL(ctx.request.url).pathname) || res.status !== 200) return res;
  const out = new Response(res.body, res);
  out.headers.set('content-security-policy', EMBED_CSP);
  out.headers.delete('x-frame-options');
  return out;
}

