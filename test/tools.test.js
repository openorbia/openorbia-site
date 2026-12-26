import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asset } from '../lib/asset-versions.js';
import { readFileSync } from 'node:fs';
import { TOOLS, ROWS, CATEGORIES, slugOf, toolBySlug, alternatives, TOPICS } from '../public/assets/tools.js';
import { formatChecked } from '../public/assets/facts.js';
import { renderTool, toolTitle, toolDescription, toolResponse } from '../lib/tool-pages.js';
import { renderHowWeCheck, howWeCheckResponse } from '../lib/how-we-check.js';
import { renderMakers } from '../lib/makers.js';
import { layout } from '../lib/layout.js';
import { renderNotFound } from '../lib/pages.js';
import { renderToolsPage } from '../lib/tools-page.js';

const root = new URL('../', import.meta.url);
const file = f => readFileSync(new URL(f, root), 'utf8');
const get = (html, re) => (html.match(re) || [])[1];
const textOf = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

// ---- /tool/<slug>/ ----

test('there is one tool per Launch List row, each with its own URL-safe slug', () => {
  assert.equal(TOOLS.length, ROWS.length);
  assert.equal(TOOLS.length, 354);   // 3 tools added 2026-11-19; ComfyUI, InvokeAI, Krita AI Diffusion and Buzz added 2026-11-29; 7 Week 2 launches (HOL Guard, Orkas, Akii SEO, Resume Claim Guard, LastBrowser, Chime Scheduler, ALR) added 2026-12-01; UVs Background Remover, Riffwise, Excellent for Mac (closed source, "web:" ids) added 2026-12-01; 13 Launch Week 3 tools added 2026-12-01; 5 security tools (Giskard, Presidio, Inspect AI, Granite Guardian, Adversarial Robustness Toolbox) added 2026-12-13; 25 candidate tools (batch 2) added 2026-12-13; 50 candidate tools (batch 3) added 2026-12-13; 50 candidate tools (batch 4) added 2026-12-13; 40 candidate tools (batch 5) added 2026-12-13; 48 website-only tools (batch 6) added 2026-12-13; 32 website-only tools (batch 7) added 2026-12-13; 3 website-only tools (batch 8) added 2026-12-13; Agenterm and Selvedge (maker submissions #95, #66) added 2026-12-13; 8 removed 2026-12-13 (6 archived repos: Flowise, Pot, Open Deep Research, UI-TARS Desktop, Tabby, Chainlit; DeepSeek V3.2 and Kokoro not updated in 6 months, models included); Kaeso and OSTUM Desktop (maker submissions #27, #65) added 2026-12-13; 21 launched tools (RefineCV from Week 2, 20 from Week 4) added 2026-12-21; Pepys Transcribe (maker submission) added 2026-12-26
  assert.equal(new Set(TOOLS.map(t => t.slug)).size, TOOLS.length);
  for (const t of TOOLS) assert.match(t.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, t.name);
  assert.equal(slugOf('Open WebUI'), 'open-webui');
  assert.equal(slugOf('  HexStrike AI! '), 'hexstrike-ai');
  assert.equal(toolBySlug('meetily').name, 'Meetily');
  assert.equal(toolBySlug('nope'), null);
});

test('every tool page has the full picture: name, description, category, license, links, Free facts, alternatives', () => {
  for (const t of TOOLS) {
    const html = renderTool(t);
    assert.equal((html.match(/<h1/g) || []).length, 1, t.name);
    assert.ok(/<h1(?: class="long")?>/.test(html) && html.includes(`>${t.name.replace(/&/g, '&amp;')}</h1>`), t.name);
    assert.ok(textOf(html).includes(t.description), `${t.name}: description`);
    assert.ok(textOf(html).includes(CATEGORIES[t.category]), `${t.name}: category`);
    assert.ok(html.includes(`<span class="tg ${t.badge}">`) || html.includes('class="tg os"') || html.includes('class="tg fsh"'), `${t.name}: license badge`);
    assert.ok(textOf(html).includes(t.license), `${t.name}: license`);
    assert.ok(html.includes(`href="${t.github || t.website}" data-tool="${t.slug}"`), `${t.name}: the tool link is the real repo address (or the website of a closed-source tool), marked for counting`);
    assert.ok(!html.includes('/go/'), `${t.name}: no /go/ links on the page`);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://www\\.openorbia\\.com/tool/${t.slug}/">`), `${t.name}: canonical`);
    // the whole Free facts box
    const f = t.facts;
    const box = get(html, /(<section class="ffacts"[\s\S]*?<\/section>)/);
    assert.ok(box, `${t.name}: Free facts box`);
    const boxText = textOf(box);
    // each fact once per page (2026-12-25): the box has the free tier and the catch; card, data, setup and the date are in Quick facts
    for (const label of ['Free tier', 'The catch']) assert.ok(boxText.includes(label), `${t.name}: ${label}`);
    for (const v of [f.freeTier, f.catch]) assert.ok(boxText.includes(v), `${t.name}: ${v}`);
    for (const label of ['Card required', 'Your data', 'Setup', 'Free facts checked']) assert.ok(!boxText.includes(label), `${t.name}: ${label} only in Quick facts`);
    const quick = textOf(get(html, /(<section class="about launch-strip"[\s\S]*?<\/section>)/));
    for (const v of [f.dataLocation, f.setup, formatChecked(f.lastChecked)]) assert.ok(quick.includes(v), `${t.name}: ${v} in Quick facts`);
  }
});

test('titles and descriptions are unique per page, in the "Is X free?" form, and short enough for search results', () => {
  const titles = new Set(), descs = new Set();
  for (const t of TOOLS) {
    const html = renderTool(t);
    const title = get(html, /<title>([^<]+)<\/title>/).replace(/&#39;/g, "'");
    const desc = get(html, /<meta name="description" content="([^"]+)"/).replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    assert.equal(title, toolTitle(t));   // "Is X free? The catch and setup", or "The catch" alone when the name is too long (2026-12-01)
    assert.ok(title.startsWith(`Is ${t.name} free? The catch`));
    assert.ok(title.length <= 62, `${t.slug}: ${title.length} characters`);
    assert.equal(title, toolTitle(t));
    assert.ok(desc.length >= 60 && desc.length <= 160, `${t.name}: description length ${desc.length}`);
    assert.ok(desc.startsWith(t.name), `${t.name}: description starts with the name`);
    assert.ok(!titles.has(title) && !descs.has(desc), `${t.name}: duplicate`);
    titles.add(title); descs.add(desc);
    assert.ok(!/noindex/.test(html));
  }
  assert.equal(toolTitle(toolBySlug('meetily')), 'Is Meetily free? The catch and setup | OpenOrbia');
});

test('the description uses the tool\'s own facts', () => {
  const d = toolDescription(toolBySlug('ai-job-search'));
  assert.ok(d.includes('A card is required') && d.includes('The catch: Needs a paid Claude plan or API credits.'), d);
  const t = toolDescription(toolBySlug('tracecat'));
  assert.ok(t.includes('No card required') && t.includes('The catch: Free plan includes SSO and audit logs'), t);
});

// changed 2026-11-06: alternatives must do the same job (a shared topic in TOPICS), not just sit in the same category
test('Alternatives: up to three tools from the same category that share a topic, never itself, stable, all with pages', () => {
  for (const t of TOOLS) {
    const alts = alternatives(t);
    assert.ok(alts.length <= 3, t.name);
    const mine = new Set(TOPICS[t.slug]);
    assert.ok(alts.every(a => a.category === t.category && a.slug !== t.slug && TOPICS[a.slug].some(k => mine.has(k))), `${t.name}: same category and a shared topic`);
    assert.equal(new Set(alts.map(a => a.slug)).size, alts.length);
    assert.deepEqual(alternatives(t).map(a => a.slug), alts.map(a => a.slug), 'same answer every time');
    const html = renderTool(t);
    for (const a of alts) assert.ok(html.includes(`href="/tool/${a.slug}/"`), `${t.name} -> ${a.name}`);
    // no peer: no Alternatives section and no "See alternatives" button, rather than unrelated tools
    assert.equal(html.includes('<h2 id="alt-h">Alternatives</h2>'), alts.length > 0, t.name);
    assert.equal(html.includes('href="#alt-h"'), alts.length > 0, t.name);
  }
  // every tool has topics, and every topic list belongs to a real tool
  assert.deepEqual(TOOLS.filter(t => !(TOPICS[t.slug] || []).length).map(t => t.slug), []);
  assert.deepEqual(Object.keys(TOPICS).filter(s => !toolBySlug(s)), []);
});

test('Alternatives follow the job, not the category: Jan suggests other local chat apps, never Twenty (a CRM)', () => {
  const jan = alternatives(toolBySlug('jan')).map(a => a.slug);
  assert.ok(!jan.includes('twenty'));
  // changed 2026-12-13: batch 2 added local chat apps after Jan in the list, so they come first (same topics, list order)
  assert.deepEqual(jan, ['nextcloud-assistant', 'lobechat', '5ire']);
  // Twenty (a CRM, AI not its core) was removed from the Launch List on 2026-11-11
  assert.equal(toolBySlug('twenty'), null);
  // changed 2026-12-01: Chime Scheduler (LinkedIn posts from your AI chat) joined, so Postiz now has one peer; a tool with no peer
  // still has none (Akii SEO is the only SEO tool)
  assert.deepEqual(alternatives(toolBySlug('postiz')).map(a => a.slug), ['chime-scheduler', 'riffwise'], 'the social posting tools suggest each other');
  assert.deepEqual(alternatives(toolBySlug('akii-seo')), [], 'a tool with no peer has no alternatives');
  assert.ok(alternatives(toolBySlug('grillkit')).every(a => TOPICS[a.slug].includes('interview')), 'interview tools suggest interview tools');
});

test('tags: local AI, the founder label and the "Not confirmed" note appear only where they apply', () => {
  for (const t of TOOLS) {
    const html = renderTool(t);
    assert.equal(html.includes('Works with local AI</span>'), t.localAI, `${t.name}: local AI tag`);
    assert.equal(html.includes("Built by Khaja Syed, OpenOrbia's founder") || html.includes('Built by Khaja Syed, OpenOrbia&#39;s founder'), t.founder, `${t.name}: founder label`);
    assert.equal(textOf(html).includes('"Not confirmed" means'), t.facts.cardRequired === 'unknown', `${t.name}: Not confirmed note`);
    assert.equal(/Card required\s*<\/dt>\s*<dd>Not confirmed/.test(html), t.facts.cardRequired === 'unknown');
    assert.equal(html.includes('Visit website'), !!t.website, `${t.name}: a website link only where a verified website is recorded`);
  }
  assert.deepEqual(TOOLS.filter(t => t.founder).map(t => t.name), ['SOC Range']);
  assert.ok(textOf(renderTool(toolBySlug('soc-range'))).includes('kept off the Launch Week leaderboard'));
});

test('/tool/<slug>/ answers 200 for a tool and a noindex 404 for anything else', async () => {
  const ok = (await toolResponse({ params: { slug: 'meetily' } }));
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-type'), /text\/html/);
  assert.ok((await ok.text()).includes('Meetily'));
  assert.equal((await toolResponse({ params: { slug: 'meetily/' } })).status, 200);
  for (const slug of ['nope', '', '../etc', 'MEETILY', 'meetily%00']) {
    const res = (await toolResponse({ params: { slug } }));
    assert.equal(res.status, 404, slug);
    assert.match(await res.text(), /noindex/);
  }
});

test('every /tools/ card name links to its tool page, and every link has a page', () => {
  const html = renderToolsPage();
  for (const t of TOOLS) assert.ok(html.includes(`<h2><a href="/tool/${t.slug}/">${t.name.replace(/&/g, '&amp;')}</a></h2>`), t.slug);
  for (const row of ROWS) assert.ok(toolBySlug(slugOf(row[0])), `${row[0]} has a page`);
});

// ---- /how-we-check/ ----

test('/how-we-check/ explains the rules, every fact, the recheck cycle, "Not confirmed", corrections and the founder\'s tools', () => {
  const html = renderHowWeCheck();
  const text = textOf(html);
  for (const t of ['An open-source license, or a real free plan', 'Updated in the last 6 months', 'AI is a core part',
    'Free tier', 'Card required', 'Your data', 'Setup', 'The catch', 'Last checked',
    "We check every tool's activity and license every month, and recheck the full Free facts at least every 3 months. Each card shows its last-checked date.",
    '"Not confirmed" means we could not verify',
    'launch@openorbia.com', 'Built by Khaja Syed, OpenOrbia\'s founder', 'kept off the Launch Week leaderboard', 'Docs checked', 'Hands-on tested']) assert.ok(text.includes(t), t);
  assert.ok(html.includes('href="mailto:launch@openorbia.com"'));
  assert.equal((html.match(/<h1/g) || []).length, 1);
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.openorbia\.com\/how-we-check\/">/);
  assert.equal(howWeCheckResponse().status, 200);
});

test('/how-we-check/ is linked from every footer, /tools/ and /makers/', () => {
  const link = '<a href="/how-we-check/">How we check tools</a>';
  assert.ok(layout({ title: 't', description: 'd', path: '/', body: '' }).includes(link), 'server-rendered footer');
  assert.ok(renderNotFound().includes(link));
  for (const f of ['public/index.html', 'public/404.html']) assert.ok(file(f).includes(link), f);
  assert.ok(renderToolsPage().includes('and the catch. ' + link), 'in the /tools/ intro');
  assert.ok(renderMakers().includes('<a href="/how-we-check/">How we check tools</a> explains'), '/makers/');
  assert.ok(renderMakers().includes(link), '/makers/ footer');
});

// The badge SVGs and the badge section of /makers/ are tested in brand.test.js

test('launch page titles fit search results (about 60 characters, cut at a word) and descriptions say what and where', async () => {
  const { launchTitle, launchDescription, TITLE_MAX } = await import('../lib/pages.js');
  const l = { name: 'Agentic Security', tagline: 'Scan AI apps for jailbreaks and prompt injection', category: 'sec', launch_week: 1, license: 'Apache-2.0' };
  const t = launchTitle(l);
  assert.ok(t.length <= TITLE_MAX, t);
  // changed 2026-12-01: the brand stays, and the tagline is shortened at a word with no "…" and no dangling "for" or "with"
  assert.equal(t, 'Agentic Security: Scan AI apps for jailbreaks | OpenOrbia');
  assert.equal(launchTitle({ name: 'PyRIT', tagline: "Microsoft's open framework for red-teaming generative AI" }), "PyRIT: Microsoft's open framework | OpenOrbia");
  assert.equal(launchTitle({ name: 'Jan', tagline: 'Offline AI chat' }), 'Jan: Offline AI chat | OpenOrbia', 'short ones keep the brand');
  const d = launchDescription(l);
  assert.ok(d.length >= 50 && d.length <= 160, d);
  assert.ok(!d.includes('launching'), 'true before and after the week: no tense');
  assert.ok(d.includes('Scan AI apps for jailbreaks and prompt injection.') && d.includes('from OpenOrbia Launch Week 1') && d.includes('(Apache-2.0)'), d);
});

// Added 2026-12-01: tool pages carry a FAQPage answered only from the tool's own Free facts; an unconfirmed card is not answered
test('tool pages have FAQ structured data built only from their own facts', async () => {
  const { toolFaq, toolFaqJsonLd, toolSoftwareJsonLd } = await import('../lib/tool-pages.js');
  const ollama = toolFaq(toolBySlug('ollama'));
  assert.deepEqual(ollama.map(([q]) => q), ['Is Ollama free?', 'Does Ollama need a credit card?', 'Does Ollama need a paid service?', 'Where does my data go with Ollama?']);
  assert.ok(ollama[0][1].startsWith(toolBySlug('ollama').facts.freeTier) && ollama[0][1].includes(`The catch: ${toolBySlug('ollama').facts.catch}`));
  assert.equal(ollama[2][1], 'No.');
  assert.ok(!toolFaq(toolBySlug('reactive-resume')).some(([q]) => q.includes('credit card')), 'card not confirmed: not answered');
  for (const t of TOOLS) {
    const html = renderTool(t), ld = toolFaqJsonLd(t);
    assert.ok(ld && ld['@type'] === 'FAQPage' && ld.mainEntity.length >= 2, t.slug);
    assert.equal(html.split('<script type="application/ld+json">').length - 1, 3, `${t.slug}: breadcrumb, FAQ and software`);
    const app = toolSoftwareJsonLd(t);
    assert.ok(app['@type'] === 'SoftwareApplication' && app.name === t.name && app.url === `https://www.openorbia.com/tool/${t.slug}/`, t.slug);
    assert.ok(app.sameAs.every(u => u.startsWith('https://')) && !('offers' in app) && !('aggregateRating' in app), `${t.slug}: only official links, no price or rating`);
  }
});
