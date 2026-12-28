// Embeddable research statistics (founder's request, 2026-12-26): a publisher pastes a small card such as
//
//     OpenOrbia Research
//     214 / 352
//     free AI tools on OpenOrbia's list pass all five freedom checks
//     Source: OpenOrbia AI Freedom Index · list version 2026-12-26
//
// into an article. The card is an SVG image at /research/stat/<id>.svg that updates itself as the data changes (cached 6 hours), so a
// published number never goes stale silently: it always shows the list version it describes. The snippet carries a plain credit
// link to /research/. Embedding never requires a followed link: any credit is fine, and the terms say so. Ids are a measure, or a
// measure and a category slug, e.g. all-five, needs-card, fully-free-security.

import { esc } from './html.js';
import { allTally, categoryTallies, RESEARCH_PATH } from './research.js';
import { VERSION } from './free-ai-index.js';

const SITE = 'https://www.openorbia.com';
export const statPath = (id, theme) => `/research/stat/${id}.svg${theme === 'light' ? '?theme=light' : ''}`;

export const MEASURES = {
  'all-five': { key: 'allFive', label: 'pass all five freedom checks' },
  'fully-free': { key: 'fullyFree', label: 'need no card and no paid service or key' },
  'no-card': { key: 'noCard', label: 'need no payment card' },
  'needs-card': { key: 'needsCard', label: 'need a payment card for the free part' },
  'needs-paid': { key: 'needsPaid', label: 'only work with a paid service or paid API key' },
  'your-data': { key: 'yourData', label: 'can keep your data on your own computer or server' },
  'open-source': { key: 'openSource', label: 'are open source' },
};

// id -> { id, value, of, label, scope } or null
export function statFor(id) {
  const m = /^([a-z-]+?)(?:-(productivity|automation-and-ai|careers|security))?$/.exec(String(id));
  if (!m || !Object.hasOwn(MEASURES, m[1])) return null;
  const meas = MEASURES[m[1]];
  const group = m[2] ? categoryTallies().find(c => c.slug === m[2]) : allTally();
  if (!group || !group.n) return null;
  const scope = m[2] ? `${group.name} tools on OpenOrbia's list` : "free AI tools on OpenOrbia's list";
  return { id: String(id), value: group[meas.key], of: group.n, label: `${scope} ${meas.label}`, scope };
}

export const statIds = () => [...Object.keys(MEASURES), ...categoryTallies().map(c => `fully-free-${c.slug}`)];

const FONT = 'system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif';
const THEMES = {
  dark: { bg: '#0b1020', line: '#3a4678', ink: '#f1f4ff', ink2: '#9fb2ff', accent: '#7cf3ff' },
  light: { bg: '#ffffff', line: '#c9d1ea', ink: '#0e1430', ink2: '#4a5a9a', accent: '#1d63d6' },
};

// Wrap a label onto at most two lines of about 46 characters
function wrap(text, max = 46) {
  const words = text.split(' '), lines = [''];
  for (const w of words) { const l = lines[lines.length - 1]; if ((l + ' ' + w).trim().length > max && lines.length < 2) lines.push(w); else lines[lines.length - 1] = (l + ' ' + w).trim(); }
  return lines;
}

export function statSvg(s, theme = 'dark') {
  const t = THEMES[theme] || THEMES.dark, W = 420, H = 188;
  const lines = wrap(s.label);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="st" font-family="${FONT}">
<title id="st">${esc(`${s.value} of ${s.of} ${s.label}. Source: OpenOrbia Research, list version ${VERSION}`)}</title>
<rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="16" fill="${t.bg}" stroke="${t.line}" stroke-width="1.5"/>
<text x="22" y="32" font-size="12" font-weight="700" letter-spacing="1.2" fill="${t.ink2}">OPENORBIA RESEARCH</text>
<text x="22" y="84" font-size="44" font-weight="800" fill="${t.ink}">${esc(String(s.value))}<tspan font-size="24" font-weight="600" fill="${t.ink2}"> / ${esc(String(s.of))}</tspan></text>
${lines.map((l, i) => `<text x="22" y="${112 + i * 19}" font-size="15" fill="${t.ink}">${esc(l)}</text>`).join('\n')}
<rect x="22" y="${H - 38}" width="${W - 44}" height="1" fill="${t.line}"/>
<text x="22" y="${H - 16}" font-size="11.5" fill="${t.ink2}">Source: OpenOrbia AI Freedom Index · list version ${esc(VERSION)}</text>
</svg>
`;
}

export const statAlt = s => `OpenOrbia Research statistic: how many ${s.scope} ${MEASURES[s.id.replace(/-(productivity|automation-and-ai|careers|security)$/, '')].label}`;
export function statSnippet(id, theme = 'dark') {
  const s = statFor(id);
  if (!s) return '';
  return `<figure><a href="${SITE}${RESEARCH_PATH}"><img src="${SITE}${statPath(id, theme)}" alt="${esc(statAlt(s))}" width="420" height="188"></a><figcaption>Source: <a href="${SITE}${RESEARCH_PATH}">OpenOrbia Research</a></figcaption></figure>`;
}

// The /research/ section: every card, with its code
export function embedSection() {
  return `<section class="about" id="embed-stats" aria-labelledby="rs-embed-h">
  <h2 id="rs-embed-h">Embed a statistic</h2>
  <p>Put a live statistic in your article. The card updates itself as tools are re-checked and always shows the list version it describes. Each snippet includes a credit link to this page. Any credit link is fine; we never ask for a followed link. For a light page, add <code>?theme=light</code> to the image address.</p>
  ${statIds().map(id => { const s = statFor(id); if (!s) return ''; const code = statSnippet(id); return `<details><summary>${esc(`${s.value} of ${s.of} ${s.label}`)}</summary>
  <p><img src="${statPath(id)}" alt="${esc(statAlt(s))}" width="420" height="188" loading="lazy" style="max-width:100%;height:auto"></p>
  <pre class="api-sample" tabindex="0" aria-label="Embed code"><code>${esc(code)}</code></pre>
  <p><button class="copy" type="button" data-copy="${esc(code)}" data-copied="Copied">Copy code</button></p>
  </details>`; }).join('\n  ')}
</section>`;
}

const SVG = { 'content-type': 'image/svg+xml; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=21600' };
export function statResponse({ params, request }) {
  const m = /^([a-z-]{1,40})\.svg$/.exec(String(params?.file ?? ''));
  const s = m && statFor(m[1]);
  if (!s) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const theme = request && new URL(request.url).searchParams.get('theme') === 'light' ? 'light' : 'dark';
  return new Response(statSvg(s, theme), { headers: SVG });
}
