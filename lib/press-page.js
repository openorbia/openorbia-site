// /press/: the OpenOrbia media center (founder's request, 2026-12-26). Everything a journalist needs in one place: what OpenOrbia
// is, the latest research findings (from lib/research.js, so they match the research page exactly), charts, brand assets, coverage,
// how to cite, and who to contact.
//
// The founder statement and bio appear only once the founder has approved the exact wording: FOUNDER_STATEMENT.approved stays false
// until then, and the page shows neither. (Drafts are kept outside this repository.)

import { esc } from './html.js';
import { layout } from './layout.js';
import { CONTACT_EMAIL, FOUNDER } from './footer.js';
import { PRESS, pressDate } from './press.js';
import { headlines, allTally, CHARTS, chartPath, RESEARCH_PATH, RESEARCH_JSON } from './research.js';
import { FREEDOM_PATH, FREEDOM_CSV, EDITION } from './freedom-index.js';
import { VERSION } from './free-ai-index.js';
import { TOOLS } from '../public/assets/tools.js';

export const PRESS_PATH = '/press/';
const SITE = 'https://www.openorbia.com';

// Set approved: true and fill in the founder's own words only after the founder approves them, word for word.
export const FOUNDER_STATEMENT = { approved: false, statement: '', bio: '' };

export const BRAND_ASSETS = [
  { file: '/icon-512.png', name: 'Logo mark, 512 × 512 PNG' },
  { file: '/favicon.svg', name: 'Logo mark, SVG' },
  { file: '/og-image.png', name: 'Social card, 1200 × 630 PNG' },
];

export function renderPress() {
  const s = allTally();
  const founder = FOUNDER_STATEMENT.approved && FOUNDER_STATEMENT.statement
    ? `<section class="about" aria-labelledby="pr-founder-h">
  <h2 id="pr-founder-h">From the founder</h2>
  <blockquote><p>${esc(FOUNDER_STATEMENT.statement)}</p><footer>${esc(FOUNDER.name)}, founder of OpenOrbia</footer></blockquote>
  ${FOUNDER_STATEMENT.bio ? `<p>${esc(FOUNDER_STATEMENT.bio)}</p>` : ''}
</section>`
    : '';
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Press</span>
  <h1>OpenOrbia <em>press</em> center</h1>
  <p>Facts, findings, charts and logos for writing about free AI tools and OpenOrbia. Everything here is free to use with a credit.</p>
  <p class="cat-how"><a href="mailto:${CONTACT_EMAIL}?subject=Press%20enquiry">Press enquiries: ${CONTACT_EMAIL}</a></p>
</section>
<section class="about" aria-labelledby="pr-what-h">
  <h2 id="pr-what-h">About OpenOrbia</h2>
  <p>OpenOrbia is a free AI tools discovery platform. It lists ${TOOLS.length} free AI tools, checks what is genuinely free against each tool's official docs, explains the catch, and runs Launch Week, a free weekly launch for new AI tools. It publishes its data openly: the <a href="${FREEDOM_PATH}">AI Freedom Index</a>, <a href="/price-watch/">Price Watch</a> and a free JSON API.</p>
  <ul>
    <li>Founded by ${esc(FOUNDER.name)} (<a href="${esc(FOUNDER.href)}" target="_blank" rel="noopener">LinkedIn</a>). Run independently, by one person.</li>
    <li>No paid rankings, and no check result is for sale. <a href="/about/#paid-h">What's paid, and what isn't</a>.</li>
    <li>How tools are checked: <a href="/how-we-check/">How we check</a>. Everything we track, on one page: <a href="/observatory/">the AI Transparency Observatory</a>.</li>
    <li>Makers can confirm or correct their listing through <a href="/partners/">Transparency Partners</a>, which never changes a check result.</li>
  </ul>
</section>
${founder}
<section class="about" aria-labelledby="pr-find-h">
  <h2 id="pr-find-h">Latest research findings</h2>
  <ul>${headlines(s).map(h => `<li>${esc(h.text)}.</li>`).join('')}</ul>
  <p class="tool-note">From <a href="${RESEARCH_PATH}">OpenOrbia Research</a> and the AI Freedom Index ${EDITION}, list version ${esc(VERSION)}. Each finding is written from the live data and appears only when the data supports it.</p>
</section>
<section class="about" aria-labelledby="pr-charts-h">
  <h2 id="pr-charts-h">Charts to download</h2>
  <ul>${Object.entries(CHARTS).map(([id, c]) => `<li><a href="${chartPath(id)}" download="openorbia-${id}.svg">${esc(c.name)}</a> (SVG)</li>`).join('')}</ul>
  <p>Data behind them: <a href="${RESEARCH_JSON}">research JSON</a> and the <a href="${FREEDOM_CSV}">tool-level CSV</a>.</p>
</section>
<section class="about" aria-labelledby="pr-cite-h">
  <h2 id="pr-cite-h">How to cite</h2>
  <ul>
    <li>Credit "OpenOrbia" and link to the page you used, for example <code>${SITE}${RESEARCH_PATH}</code>. The data and charts are licensed <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</li>
    <li>Give the list version (today ${esc(VERSION)}): numbers change as tools are re-checked.</li>
    <li>Say "of the tools on OpenOrbia's list", not "of all AI tools": the list is free tools that passed our listing rule.</li>
    <li>"Fully free" means no card and no paid service or key needed. "Runs free" means no paid service required; some of those offer one as an option.</li>
  </ul>
  <p class="tool-note">Example: OpenOrbia, AI Freedom Index ${EDITION} (list version ${esc(VERSION)}), ${SITE}${FREEDOM_PATH}</p>
</section>
<section class="about" aria-labelledby="pr-brand-h">
  <h2 id="pr-brand-h">Brand assets</h2>
  <ul>${BRAND_ASSETS.map(a => `<li><a href="${a.file}" download>${esc(a.name)}</a></li>`).join('')}</ul>
  <p class="tool-note">Write the name as one word, OpenOrbia. Please don't change the logo's colors or shape.</p>
</section>
${PRESS.length ? `<section class="about" aria-labelledby="pr-cov-h">
  <h2 id="pr-cov-h">Coverage</h2>
  <ul>${PRESS.map(a => `<li>Featured in ${esc(a.outlet)}: <a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.title)}</a>, ${esc(pressDate(a.date))}</li>`).join('')}</ul>
</section>` : ''}
<section class="about cat-more" aria-labelledby="pr-contact-h">
  <h2 id="pr-contact-h">Press contact</h2>
  <p>Questions, interviews or data requests: <a href="mailto:${CONTACT_EMAIL}?subject=Press%20enquiry">${CONTACT_EMAIL}</a>. Corrections to a tool's listing: <a href="mailto:launch@openorbia.com">launch@openorbia.com</a>.</p>
</section>`;
  return layout({
    title: 'Press center: research, charts and logos | OpenOrbia',
    description: 'Press center for OpenOrbia: latest free AI tool research, charts to download, brand assets, how to cite the data, and the press contact.',
    path: PRESS_PATH,
    body,
  });
}

export const pressResponse = () => new Response(renderPress(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
