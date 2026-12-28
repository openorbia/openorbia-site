// /state-of-free-ai/: "State of Free AI", the citable summary of the Free AI Index (founder's request, 2026-12-24: a data report
// that journalists, newsletters and bloggers can quote and link to). Every number is counted from public/assets/tools.js when the
// page loads, and from data/free-ai-index.json for what changed; nothing is typed in. The charts are SVG images at
// /state-of-free-ai/<chart>.svg, made from the same counts, with the source and version date drawn into the image, so a chart
// copied anywhere still says where it came from. Each has an embed snippet: the image inside a plain link back to this page.
//
// Honest by design: the page says the tools are OpenOrbia's list (not a random sample of all AI tools), what "free" means here,
// and that a change means our listing changed. One color per chart (a single series), labels on every bar, and the numbers as a
// table beside each chart, so nothing depends on color.

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { TOOLS } from '../public/assets/tools.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };
import { INDEX_PATH, INDEX_API_PATH, VERSION } from './free-ai-index.js';
import { API_PATH } from './tools-api.js';
import { CONTACT_EMAIL } from './footer.js';
import { dayLabelLong } from './time.js';

export const STATE_PATH = '/state-of-free-ai/';
const SITE = 'https://www.openorbia.com';
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
const noon = date => Date.parse(`${date}T12:00:00Z`);

// tools -> the groups each chart shows: [{ label, n }], biggest first where order carries no meaning
export function stateOf(tools = TOOLS) {
  const count = (groups, pick) => groups.map(([label, test]) => ({ label, n: tools.filter(t => test(pick(t))).length }));
  const paid = count([['Nothing paid needed', v => v === 'none'], ['Free, paid extras optional', v => v === 'optional'], ['Needs a paid service to work', v => v === 'required']], t => t.facts.paidDeps?.level);
  const local = count([['Works with a local AI model', v => v], ['Cloud AI only', v => !v]], t => t.localAI);
  const lic = l => String(l || '');
  const license = count([
    ['MIT', l => /^MIT\b/.test(l)],
    ['Apache-2.0', l => /^Apache-2\.0\b/.test(l)],
    ['GPL or AGPL', l => /^A?GPL-/.test(l)],
    ['Proprietary, free plan or free use', l => /^Proprietary/.test(l)],
    ['Other licenses', l => !/^(MIT\b|Apache-2\.0\b|A?GPL-|Proprietary)/.test(l)],
  ], t => lic(t.license));
  const where = count([['Runs on your computer', v => /^Runs on your computer/.test(v)], ['Your own server', v => /^Your server/.test(v)], ["The vendor's cloud", v => /^Vendor cloud/.test(v)], ['Other or not stated', v => !/^(Runs on your computer|Your server|Vendor cloud)/.test(v)]], t => String(t.facts.dataLocation || ''));
  const setup = count([['Install and self-host', v => v === 'Install & self-host'], ['In the browser, ready to use', v => v === 'Browser, ready to use'], ['Desktop app', v => v === 'Desktop app'], ['Other', v => !['Install & self-host', 'Browser, ready to use', 'Desktop app'].includes(v)]], t => t.facts.setup);
  const card = count([['No card needed', v => v === 'no'], ["Docs don't say", v => v !== 'no' && v !== 'yes'], ['Card required', v => v === 'yes']], t => t.facts.cardRequired);
  const drop0 = g => g.filter(x => x.n > 0);
  return {
    total: tools.length,
    withCatch: tools.filter(t => String(t.facts.catch || '').trim()).length,
    charts: {
      paid: { title: 'What “free” really means', groups: drop0(paid) },
      local: { title: 'Can it run on your own AI model?', groups: drop0(local) },
      where: { title: 'Where your data goes', groups: drop0(where) },
      license: { title: 'Licenses', groups: drop0(license) },
      setup: { title: 'How you start', groups: drop0(setup) },
      card: { title: 'Do you need a payment card?', groups: drop0(card) },
    },
  };
}
export const CHARTS = ['paid', 'local', 'where', 'license', 'setup', 'card'];

// What the Index's history shows: tools tracked since the first version, and the Free facts that changed
export function changesSince(entries = HISTORY.entries) {
  const fields = {}; const licenses = [];
  for (const e of entries.slice(1)) for (const c of e.changed) for (const f of c.fields) {
    fields[f.field] = (fields[f.field] || 0) + 1;
    if (f.field === 'license') licenses.push({ date: e.date, slug: c.slug, name: c.name, from: f.from, to: f.to });
  }
  return { first: entries[0].date, firstCount: entries[0].counts?.tools ?? entries[0].added.length, versions: entries.length, factChanges: Object.values(fields).reduce((a, b) => a + b, 0), fields, licenses };
}

// ---- the chart images ----

const W = 720, PAD = 32, LABEL_W = 270, ROW = 46, BAR_H = 22, TOP = 92;
const INK = '#141a33', MUTED = '#5a6283', BAR = '#4a5ee8', TRACK = '#eceffa';
export function chartSvg(key, s = stateOf(), version = VERSION) {
  const c = s.charts[key];
  if (!c) return null;
  const max = Math.max(...c.groups.map(g => g.n), 1);
  const barW = W - PAD * 2 - LABEL_W - 110;
  const H = TOP + c.groups.length * ROW + 64;
  const rows = c.groups.map((g, i) => {
    const y = TOP + i * ROW;
    const w = Math.max(4, Math.round((g.n / max) * barW));
    const x = PAD + LABEL_W;
    return `<text x="${PAD}" y="${y + BAR_H / 2 + 5}" font-size="15" fill="${INK}">${esc(g.label)}</text>
<rect x="${x}" y="${y}" width="${barW}" height="${BAR_H}" rx="4" fill="${TRACK}"/>
<rect x="${x}" y="${y}" width="${w}" height="${BAR_H}" rx="4" fill="${BAR}"/>
<text x="${x + barW + 12}" y="${y + BAR_H / 2 + 5}" font-size="15" font-weight="700" fill="${INK}">${pct(g.n, s.total)}%<tspan font-weight="400" fill="${MUTED}"> · ${number(g.n)}</tspan></text>`;
  }).join('\n');
  const alt = `${c.title}: ${c.groups.map(g => `${g.label} ${pct(g.n, s.total)}% (${g.n})`).join(', ')}. ${s.total} free AI tools, OpenOrbia State of Free AI, ${version}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}" font-family="system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<title>${esc(alt)}</title>
<rect width="${W}" height="${H}" rx="14" fill="#ffffff"/>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14" fill="none" stroke="#dfe3f3"/>
<text x="${PAD}" y="46" font-size="22" font-weight="800" fill="${INK}">${esc(c.title)}</text>
<text x="${PAD}" y="70" font-size="14" fill="${MUTED}">${number(s.total)} free AI tools listed on OpenOrbia, checked against their official docs</text>
${rows}
<text x="${PAD}" y="${H - 24}" font-size="13" fill="${MUTED}">Source: OpenOrbia, State of Free AI (version ${esc(version)}) · openorbia.com/state-of-free-ai</text>
</svg>`;
}

// The embed code for one chart: the image inside a plain link to this page, then a text credit
export const embedSnippet = (key, s = stateOf()) => `<a href="${SITE}${STATE_PATH}"><img src="${SITE}${STATE_PATH}${key}.svg" alt="${esc(`${s.charts[key].title}: chart from OpenOrbia's State of Free AI`)}" width="720" loading="lazy"></a>
<p>Source: <a href="${SITE}${STATE_PATH}">State of Free AI</a>, OpenOrbia (version ${VERSION})</p>`;

// ---- the page ----

export function renderState(now = Date.now()) {
  const s = stateOf();
  const h = changesSince();
  const g = (k, label) => s.charts[k].groups.find(x => x.label === label)?.n || 0;
  const none = g('paid', 'Nothing paid needed'), optional = g('paid', 'Free, paid extras optional'), required = g('paid', 'Needs a paid service to work');
  const local = g('local', 'Works with a local AI model'), mine = g('where', 'Runs on your computer');
  const open = TOOLS.filter(t => t.badge === 'os').length;
  const noCard = g('card', 'No card needed'), unstated = g('card', "Docs don't say");
  const asOf = dayLabelLong(noon(VERSION));
  const findings = [
    [`${pct(none, s.total)}%`, `need nothing paid at all. ${pct(optional, s.total)}% are free with paid extras, and ${pct(required, s.total)}% (${required} tools) need a paid service, such as an AI provider's API key, to do their job.`],
    [`${pct(local, s.total)}%`, `can run with an AI model on your own computer or server, so prompts don't have to leave it. ${pct(mine, s.total)}% run on your computer outright.`],
    [`${pct(open, s.total)}%`, `are open source. MIT (${g('license', 'MIT')}) and Apache-2.0 (${g('license', 'Apache-2.0')}) are the most common licenses.`],
    [`${s.withCatch} of ${s.total}`, `have a catch worth knowing before you start: a limit, a missing feature or a paid add-on. We wrote each one down.`],
    [`${pct(noCard, s.total)}%`, `say no payment card is needed. For ${unstated} tools (${pct(unstated, s.total)}%) the official docs don't say either way.`],
  ];
  const cite = `OpenOrbia (${VERSION.slice(0, 4)}). State of Free AI. Free AI Index, version ${VERSION}. ${SITE}${STATE_PATH}`;
  const chartBlock = k => {
    const c = s.charts[k];
    return `<figure class="sf-chart" id="chart-${k}">
  <img src="${STATE_PATH}${k}.svg" alt="" width="720" height="${TOP + c.groups.length * ROW + 64}" loading="lazy">
  <figcaption>
    <table class="sf-table"><caption>${esc(c.title)}</caption><thead><tr><th scope="col">Group</th><th scope="col">Tools</th><th scope="col">Share</th></tr></thead>
    <tbody>${c.groups.map(x => `<tr><th scope="row">${esc(x.label)}</th><td>${number(x.n)}</td><td>${pct(x.n, s.total)}%</td></tr>`).join('')}</tbody></table>
    <p class="sf-embed"><button class="copy" type="button" data-copy="${esc(embedSnippet(k, s))}" data-copied="Copied">Copy embed code</button> <a href="${STATE_PATH}${k}.svg">Chart image (SVG)</a></p>
  </figcaption>
</figure>`;
  };
  const licenseNews = h.licenses.length ? `<p>License changes our checks caught: ${h.licenses.map(l => `<a href="/tool/${esc(l.slug)}/">${esc(l.name)}</a> (${esc(l.from)} → ${esc(l.to)}, ${esc(dayLabelLong(noon(l.date)))})`).join('; ')}.</p>` : '';
  const body = `<section class="lboard-hero cat-hero sf-hero">
  <span class="badge"><i></i>Version ${esc(VERSION)} · free to reuse under CC BY 4.0</span>
  <h1>State of <em>Free AI</em></h1>
  <p>What ${number(s.total)} free AI tools really cost, where your data goes and what the catch is: every tool checked against its official docs. The numbers update as the list does; quote them with the version date.</p>
</section>
<section class="about sf-key" aria-labelledby="sf-key-h">
  <h2 id="sf-key-h">Key findings</h2>
  <ul class="sf-findings">${findings.map(([big, text]) => `<li><b>${esc(big)}</b><span>${esc(text)}</span></li>`).join('')}</ul>
</section>
<section class="about" aria-labelledby="sf-charts-h">
  <h2 id="sf-charts-h">The charts</h2>
  <p>Free to use in articles, newsletters and slides. The embed code links back here, so readers can check the numbers.</p>
  ${CHARTS.map(chartBlock).join('\n')}
</section>
<section class="about" aria-labelledby="sf-change-h">
  <h2 id="sf-change-h">What changed since ${esc(dayLabelLong(noon(h.first)))}</h2>
  <p>The Index started with ${number(h.firstCount)} tools and lists ${number(s.total)} today, over ${number(h.versions)} versions. ${number(h.factChanges)} Free facts changed in our listings along the way: catches, free tiers, licenses, setup and where data goes. A change means our listing changed (a correction, a re-check, or a change by the maker).</p>
  ${licenseNews}
  <p><a href="${INDEX_PATH}changes/">Every change, version by version</a></p>
</section>
<section class="about" aria-labelledby="sf-method-h">
  <h2 id="sf-method-h">How the numbers are made</h2>
  <ul>
    <li><b>Which tools:</b> every tool on OpenOrbia's list: free to use, with a real free plan, or open source. Paid-only tools aren't listed, so this describes free AI tools people can use today, not a random sample of all AI products.</li>
    <li><b>The facts:</b> each tool's free tier, card requirement, paid dependencies, data location, setup and catch are read from its official pages, with the source linked on its tool page, and re-checked at least every 3 months. <a href="/how-we-check/">How we check tools</a>.</li>
    <li><b>“Needs a paid service”:</b> the tool itself is free, but doing its main job needs something paid, usually an AI provider's API key.</li>
    <li><b>Not in the counts:</b> votes, stars, traffic and anything a maker paid for. Nobody can pay to change these numbers.</li>
  </ul>
</section>
<section class="about" aria-labelledby="sf-press-h">
  <h2 id="sf-press-h">For journalists and writers</h2>
  <p>Quote anything here: the charts and data are licensed <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Please credit OpenOrbia, link to this page and give the version date (${esc(asOf)}), since the numbers move as tools change.</p>
  <div class="contact"><code id="sf-cite">${esc(cite)}</code><button class="copy" type="button" data-copy="${esc(cite)}" data-copied="Copied" aria-describedby="sf-cite">Copy citation</button></div>
  <ul>
    <li>The data, free and without a key: <a href="${API_PATH}">${esc(API_PATH)}</a> (every tool and its facts) and <a href="${INDEX_API_PATH}">${esc(INDEX_API_PATH)}</a> (every version and change).</li>
    <li>Every tool graded on five freedoms, with CSV and JSON downloads: <a href="/ai-freedom-index/">the AI Freedom Index 2027</a>.</li>
    <li>Monthly reports and the change history: <a href="${INDEX_PATH}">the Free AI Index</a>.</li>
    <li>Questions, or a cut of the data for a story: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</li>
  </ul>
</section>`;
  return layout({
    title: `State of Free AI: ${s.total} free AI tools, checked | OpenOrbia`,
    description: `Only ${pct(none, s.total)}% of free AI tools need nothing paid; ${pct(local, s.total)}% run on local AI; every one has a catch. ${s.total} tools checked against official docs. Charts and data free to reuse.`,
    path: STATE_PATH,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'Dataset', name: 'State of Free AI (OpenOrbia Free AI Index)',
      description: `${s.total} free AI tools with checked Free facts: cost, card, paid dependencies, data location, license, setup and the catch.`,
      url: `${SITE}${STATE_PATH}`, version: VERSION, dateModified: VERSION, isAccessibleForFree: true, license: 'https://creativecommons.org/licenses/by/4.0/',
      creator: { '@type': 'Organization', name: 'OpenOrbia', url: SITE },
      distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE}${API_PATH}` }, { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE}${INDEX_API_PATH}` }],
    },
    body,
  });
}

export const stateResponse = () => new Response(renderState(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });

export function chartResponse({ params }) {
  const key = String(params?.chart || '').replace(/\.svg$/, '');
  const svg = /\.svg$/.test(String(params?.chart || '')) ? chartSvg(key) : null;
  if (!svg) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' } });
}
