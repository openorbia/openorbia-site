import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asset } from '../lib/asset-versions.js';
import { readFileSync } from 'node:fs';
import { TOOLS, ROWS, canFeature, toolBySlug } from '../public/assets/tools.js';
import { matchesRow, parseFilters } from '../public/assets/launch-filters.js';
import { pickFeatured, renderFeatured, PINNED_SEC } from '../lib/featured.js';
import { MAKERS_CONFIRMED, MAKERS_INVITED } from '../lib/site.js';
import { confidenceByRepo, featuredHtml } from '../scripts/build-home.mjs';

const root = new URL('../', import.meta.url);
const file = f => readFileSync(new URL(f, root), 'utf8');
const home = file('public/index.html');
const data = JSON.parse(file('data/free-facts.json'));

test('the featured tools on the page are exactly what lib/featured.js picks (run npm run build:home after changing the data)', () => {
  const block = home.slice(home.indexOf('<!-- featured:start -->') + '<!-- featured:start -->'.length, home.indexOf('<!-- featured:end -->')).trim();
  assert.equal(block, featuredHtml());
});

test('four existing tools are featured: 1 security, 1 job seekers, 1 small business, 1 local AI, all different, none ruled out (four since 2026-12-28)', () => {
  const picks = pickFeatured(TOOLS, confidenceByRepo);
  assert.equal(picks.length, 4);
  const roles = picks.map(p => p.role).sort();
  assert.deepEqual(roles, ['biz', 'job', 'local', 'sec']);
  assert.equal(new Set(picks.map(p => p.tool.slug)).size, 4);
  for (const { tool, role } of picks) {
    assert.ok(canFeature(tool), tool.name);
    assert.ok(toolBySlug(tool.slug), 'an existing tool');
    if (role === 'sec') assert.equal(tool.category, 'sec');
    if (role === 'job') assert.equal(tool.category, 'job');
    if (role === 'biz') assert.equal(tool.category, 'biz');
    if (role === 'local') assert.ok(tool.localAI);
  }
  assert.ok(!picks.some(p => p.tool.slug === 'hexstrike-ai'), 'HexStrike AI is never featured');
});

test('picks prefer confidence high with no paid dependency, then no paid dependency, then high confidence', () => {
  const mk = (slug, category, level, localAI = false) => ({ slug, name: slug, repo: `o/${slug}`, category, localAI, facts: { paidDeps: { level }, task: 't', freeTier: 'f', cardRequired: 'no', setup: 's', catch: 'c' } });
  const tools = [mk('a', 'sec', 'optional'), mk('b', 'sec', 'none'), mk('c', 'sec', 'optional'), mk('d', 'sec', 'none'), mk('e', 'job', 'optional'), mk('f', 'biz', 'none'), mk('g', 'biz', 'none', true)];
  const conf = { 'o/a': 'high', 'o/b': 'medium', 'o/c': 'medium', 'o/d': 'high', 'o/e': 'medium', 'o/f': 'medium', 'o/g': 'medium' };
  const picks = pickFeatured(tools, conf);
  assert.deepEqual(picks.filter(p => p.role === 'sec').map(p => p.tool.slug).sort(), ['d'], 'high+none comes first');
  assert.equal(pickFeatured(tools, { ...conf, 'o/a': 'high', 'o/c': 'high', 'o/b': 'medium', 'o/d': 'medium' }).filter(p => p.role === 'sec').map(p => p.tool.slug).sort().join(), 'b', 'none-paid beats high-but-optional; ties go to list order');
  // a ruled-out tool is skipped even when it would win
  const ruled = tools.map(t => (t.slug === 'd' ? { ...t, facts: { ...t.facts, featureOnHomepage: false } } : t));
  assert.ok(!pickFeatured(ruled, conf).some(p => p.tool.slug === 'd'));
});

test('each featured card has the task line, the Free line, the card and setup chips, the Catch line, the docs-checked date and a link to the tool page, from the data file', () => {
  for (const { tool } of pickFeatured(TOOLS, confidenceByRepo)) {
    const e = data.find(x => x.repo === tool.repo);
    const card = home.slice(home.indexOf(`data-tool-slug="${tool.slug}"`));
    const one = card.slice(0, card.indexOf('</article>'));
    const amp = s => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;');
    const card3 = { yes: 'Card needed', no: 'No card', unknown: 'Card: not confirmed' }[e.cardRequired];
    for (const text of [amp(e.task), `<p class="ft-free" title="${amp(e.freeTier)}"><b>Free:</b> ${amp(e.freeTier)}</p>`, `<li>${card3}</li>`, `<li>${amp(e.setup)}</li>`, `<p class="ft-catch" title="${amp(e.catch)}"><b>Catch:</b> ${amp(e.catch)}</p>`]) assert.ok(one.includes(text), `${tool.name}: ${text}`);
    assert.ok(one.includes('<a class="mark mark-docs" href="/how-we-check/"><span aria-hidden="true">✓</span> Docs checked '), `${tool.name}: docs checked`);
    assert.equal((one.match(new RegExp(`href="/tool/${tool.slug}/"`, 'g')) || []).length, 2, 'name and "See the facts" both link to the tool page');
  }
  assert.equal((home.match(/class="ft" data-tool-slug/g) || []).length, 4);
});


test('the four task links are filtered or search URLs that each return results', () => {
  // the task links in the page itself (the footer's site map has filter links of its own)
  // (the category cards have topic links of their own, checked in test/categories.test.js)
  const tasks = home.slice(home.indexOf('<ul class="tasks"'), home.indexOf('</ul>', home.indexOf('<ul class="tasks"')));
  const links = [...tasks.matchAll(/<li><a href="(\/tools\/\?[^"]+)">([^<]+)<\/a><\/li>/g)].map(m => [m[1].replace(/&amp;/g, '&'), m[2]]);
  assert.deepEqual(links.map(l => l[1]), ['Transcribe meetings', 'Tailor a resume', 'Chat with documents', 'Test AI for vulnerabilities']);   // four since the 2026-12-27 declutter
  for (const [href, label] of links) {
    const state = parseFilters(new URL(href, 'https://www.openorbia.com').search);
    const hits = ROWS.filter(r => matchesRow(r, state));
    assert.ok(hits.length >= 1, `${label} returns results (${hits.length})`);
    assert.ok(state.q || state.for !== 'all', `${label} is filtered`);
  }
});

test('the search also matches the plain-language task line', () => {
  assert.ok(ROWS.some(r => matchesRow(r, { ...parseFilters(''), q: 'transcribe' })));
  assert.ok(!ROWS.some(r => matchesRow(r, { ...parseFilters(''), q: 'zzzz-no-such-task' })));
});

test('the hero: the same headline, the discovery lede, "Explore free AI tools" and "How we check tools" (Find my free setup has its card further down); the signup stays further down', () => {
  // the founder's headline stays; changed 2026-11-19 (platform positioning): the lede names every kind of task, not three
  // audiences, and says what is free and what is not
  assert.ok(home.includes('<h1>Where free AI tools <em>take off</em>.</h1>'));
  // changed 2026-12-01 (outside audit): the hero says it is a place to find AI tools that are actually free, then what you get;
  // shortened 2026-12-02 (founder): one line, then three checked pills for what every tool shows
  // 2026-12-27 declutter (founder): the three pills became part of one plain sentence, so the first screen holds less
  assert.ok(home.includes('<p class="lede"><b class="lede-lead">Free AI tools, <span class="grad">verified</span>. The catch, spelled out. Rankings nobody can buy.</b> Open source or a real free plan, for productivity, automation, careers and security, each checked against its official docs, with what needs a paid API shown up front. <a href="/why-openorbia/">How we’re different</a></p>'));
  assert.ok(!home.includes('lede-ticks'));
  const hero = home.slice(home.indexOf('<section class="hero">'), home.indexOf('</section>', home.indexOf('<section class="hero">')));
  assert.deepEqual([...hero.matchAll(/<a class="btn (pri|ghost)" href="([^"]+)">([^<]+)<\/a>/g)].map(m => [m[1], m[2], m[3]]),
    [['pri', '/tools/', 'Explore free AI tools'], ['ghost', '/how-we-check/', 'How we check tools']]);
  // 2026-12-27 declutter: the setup helper left the hero; it keeps its card under Free tools to try first
  assert.ok(!hero.includes('/request/'), 'not in the hero');
  assert.ok(home.includes('<a class="ft ft-ask" href="/request/">'), 'Find my free setup keeps its card');
  assert.ok(!hero.includes('Get launch updates') && !hero.includes('href="#join"'), 'the launch-updates link is out of the hero');
  assert.match(home, /<section class="join" id="join"/, 'the waitlist section stays');
  // changed 2026-11-23 (founder: bigger 3D hero): on phones the planet sits above the headline, kept to 136px so the buttons
  // stay on the first screen
  assert.match(home, /@media \(max-width:820px\)\{\.hero\{grid-template-columns:minmax\(0,1fr\);grid-template-areas:"orb" "badge" "h1"[^}]*\}\.hero \.orb\{max-width:136px/);
  assert.match(home, /\.hero\{padding-block:clamp\(16px,3vh,24px\) 12px/);
});

// changed 2026-11-29 (founder): one box per audience, in order. Visitors first (this week, search, featured, first results,
// categories), then the readers' signup, then the makers' box and how launching works, then Ask AI.
test('six parts, in order: hero with search, featured tools, the launch column, categories, the trust strip, signup (2026-12-02); none is empty', () => {
  const at = s => { const i = home.indexOf(s); assert.ok(i > 0, s); return i; };
  const order = [at('<section class="hero">'), at('<section class="hsearch"'), at('<section class="featured"'), at('<section class="week" id="week"'), at('<section class="cats"'), at('<section class="trust"'), at('<section class="join" id="join"')];
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(home.indexOf('<section', order[0] + 10), order[1], 'search comes right after the hero');
  for (const gone of ['<section class="path"', '<section class="frs-sec"', '<section class="how"', '<section class="mk"', '<section class="askai"']) assert.ok(!home.includes(gone), `${gone} is gone (2026-11-30)`);
  // the trust strip: four numbers from the Launch List itself, in the page by npm run build:home
  const trust = home.slice(order[5], home.indexOf('</section>', order[5]));
  assert.ok(trust.includes('<h2 class="sec-h" id="trust-h">Why trust OpenOrbia</h2>'));
  assert.match(trust, /<ul class="trust-list">/);
  for (const label of ['free AI tools listed', 'run free, no paid service required', 'paid rankings, ever', 'newest docs check']) assert.ok(trust.includes(`<span>${label}</span>`), label);
  for (const m of home.matchAll(/<section[^>]*>([\s\S]*?)<\/section>/g)) assert.ok(m[1].replace(/<[^>]+>/g, '').trim().length > 20, 'a section has text');
});

test('the static week block describes the weekly launches (no stale countdown); launch.js shows cards with vote buttons and the closing time', () => {
  // since launch day (2026-11-23) the static box is what crawlers and visitors without JavaScript see, so it stays true every week
  assert.ok(home.includes('New free AI tools launch every Monday. Upvote the ones you\'d use until Sunday at 11:59 PM Central.'));
  const box = home.slice(home.indexOf('<section class="week"'), home.indexOf('</section>', home.indexOf('<section class="week"')));
  assert.ok(!/Coming Monday|data-countdown=|is coming<\/h2>/.test(box), 'no pre-launch countdown or "coming" text in the static box');
  assert.ok(!/makers confirmed|data-makers/.test(home), 'no makers line (removed 2026-11-19)');
  const js = file('public/assets/launch.js');
  // the closing time's wording comes from the API (lib/voting-window.js), never written in the script
  assert.ok(js.includes('`Voting closes ${data.closes_text}`') && !/(?:CT|Central|Pacific)/.test(js));
  assert.ok(js.includes("el('button', 'vote')") && js.includes("btn.dataset.state = state"));
  assert.ok(js.includes('data.voted') && js.includes("'ended'"), 'the visitor\'s votes and the closed state are handled');
  assert.ok(js.includes("id = 'vote-status'"), 'a live region for the vote result');
  // the vote button and the shared script are on the homepage
  assert.match(home, /\.vote\{/);
  assert.ok(home.includes(`<script src="${asset('launch.js')}" defer></script>`));
});

test('the homepage links to Find me a free tool, Submit a tool and the Launch List, and has no horizontal-overflow traps', () => {
  assert.ok(home.includes('href="/request/"') && home.includes('href="/submit/"') && home.includes('href="/tools/"'));
  assert.ok(!/min-width:\s*\d{3,}px/.test(home), 'no fixed minimum widths');
  assert.match(home, /\.feat\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(min\(100%,290px\),1fr\)\)/);
});

test('canFeature: the founder\'s own tools are never featured, nor a tool with featureOnHomepage: false, nor one whose card fact is Not confirmed', () => {
  const mk = (over = {}) => ({ slug: 'x', founder: false, facts: { cardRequired: 'no' }, ...over });
  assert.equal(canFeature(mk()), true);
  assert.equal(canFeature(mk({ founder: true })), false);
  assert.equal(canFeature(mk({ facts: { cardRequired: 'no', featureOnHomepage: false } })), false);
  // a featured card shows Free, Card and Catch: a card fact that is missing or "Not confirmed" would be a gap (PR E, 2026-11-25)
  assert.equal(canFeature(mk({ facts: { cardRequired: 'yes' } })), true);
  assert.equal(canFeature(mk({ facts: { cardRequired: 'unknown' } })), false);
  assert.equal(canFeature(mk({ facts: {} })), false);
  assert.equal(canFeature(mk({ founder: true, facts: { cardRequired: 'no', featureOnHomepage: true } })), false, 'the founder rule cannot be switched off by the data');
  // every founder tool on the Launch List, HexStrike AI, Reactive Resume (card Not confirmed) and the 13 Launch Week 3 additions
  // (featureOnHomepage: false until they have been through a launch, 2026-12-01) fail canFeature; nothing else does
  const founders = TOOLS.filter(t => t.founder);
  assert.deepEqual(founders.map(t => t.name), ['SOC Range']);
  assert.deepEqual(TOOLS.filter(t => !canFeature(t)).map(t => t.name).sort(), ['Adobe Podcast', 'Amazon Q Developer', 'Anarlog', 'ApplyPack', 'AskYourPDF', 'Augustus', 'Auphonic', 'Bardeen', 'Bolt.new', 'Botpress', 'Brave Leo', 'Careerflow', 'ChatPDF', 'Cisco MCP Scanner', 'Cleanup.pictures', 'Clipdrop', 'Devin Desktop', 'Dossier', 'ElevenLabs', 'Fathom', 'FeedLog', 'Gemini Notebook', 'Google Colab', 'Grammarly', 'Grok', 'Grok Build', 'Groq', 'HexStrike AI', 'HuggingChat', 'Huru', 'Immersive Translate', 'Jobscan', 'Jules', 'Kimi', 'LM Studio', 'Le Chat', 'Local AI Interviewer', 'Local Deep Research', 'LoopCV', 'Metis', 'Moises', 'Msty Studio', 'Mubert', 'NVIDIA API Catalog', 'Napkin', 'Onyx', 'Orkas', 'Otter', 'Qwen Chat', 'Reactive Resume', 'Recraft', 'Replit', 'Resume Worded', 'ResumeForge', 'SOC Range', 'Simplify Copilot', 'Spikee', 'Stellenpilot', 'Suno', 'ThunderAI', 'Uizard', 'Vocal Remover', 'v0']);   // + the 13 Launch Week 3 additions (featureOnHomepage: false until launched, 2026-12-01) 22 batch 6, 19 batch 7 and 3 batch 8 website-only tools (card Not confirmed, 2026-12-13)
  // so none of them is on the homepage
  for (const t of [...founders, toolBySlug('hexstrike-ai'), toolBySlug('reactive-resume')]) assert.ok(!home.includes(`data-tool-slug="${t.slug}"`), t.name);
});

test('garak is the first security pick; promptfoo takes its place only when garak cannot be featured; SOC Range is gone', () => {
  assert.deepEqual(PINNED_SEC, ['garak', 'promptfoo']);
  const picks = pickFeatured(TOOLS, confidenceByRepo);
  assert.deepEqual(picks.filter(p => p.role === 'sec').map(p => p.tool.slug), ['garak']);
  assert.ok(home.includes('data-tool-slug="garak"') && !home.includes('data-tool-slug="soc-range"'));
  const without = slug => TOOLS.map(t => (t.slug === slug ? { ...t, facts: { ...t.facts, featureOnHomepage: false } } : t));
  assert.equal(pickFeatured(without('garak'), confidenceByRepo).filter(p => p.role === 'sec')[0].tool.slug, 'promptfoo');
  assert.ok(!pickFeatured(without('garak'), confidenceByRepo).some(p => p.tool.slug === 'garak'));
  const neither = TOOLS.map(t => (['garak', 'promptfoo'].includes(t.slug) ? { ...t, founder: true } : t));
  const secs = pickFeatured(neither, confidenceByRepo).filter(p => p.role === 'sec').map(p => p.tool.slug);
  assert.equal(secs.length, 1);
  assert.ok(!secs.includes('garak') && !secs.includes('promptfoo'));
});

test('MAKERS_CONFIRMED and MAKERS_INVITED stay for the launch check, but the site no longer shows them (2026-11-19)', () => {
  assert.equal(MAKERS_CONFIRMED, 46);   // all 46 makers confirmed (2026-11-19)
  assert.equal(MAKERS_INVITED, 26);
  assert.ok(!home.includes('makers confirmed') && !home.includes('invited</p>'));
});

test('makers: the slim bar sends the link to /submit/, and the signup box has one line to the makers page', () => {
  const bar = home.slice(home.indexOf('<section class="mkbar"'), home.indexOf('</section>', home.indexOf('<section class="mkbar"')));
  assert.match(bar, /<form class="mk-form mkbar-form" action="\/submit\/" method="get">/);
  assert.match(bar, /name="url" type="text" inputmode="url"/);
  const line = home.match(/<p class="join-mk">([\s\S]*?)<\/p>/)[1];
  assert.ok(line.includes('<a href="/makers/">see how launching works</a>') && line.includes('<a href="/submit/">submit it</a>'));
  assert.ok(!/guarantee|rank #?1|backlink/i.test(bar + line), 'no ranking promises');
  const tp = file('lib/tool-pages.js');
  assert.ok(!/toolHref\(tool\)\)}"[^>]*rel="[^"]*nofollow/.test(tp), 'the tool page link to the maker stays followed');
  const js = file('public/assets/forms.js');
  assert.ok(js.includes("q.get('url')") && js.includes("form.dataset.kind === 'submit'"), '/submit/ fills the link from ?url=');
});

test('Launch Week lives in a right-hand rail on wide screens: next week, then this week, in one aside, in the same place for narrow screens (no winners on the homepage)', () => {
  const rail = home.slice(home.indexOf('<aside class="rail"'), home.indexOf('</aside>'));
  assert.match(rail, /<aside class="rail" id="rail" aria-label="Launch Week">/);
  assert.ok(rail.includes('<section class="nextwk" id="nextwk"') && rail.includes('<section class="week" id="week"'));
  assert.ok(rail.indexOf('id="nextwk"') < rail.indexOf('id="week"'), "next week's launches sit above this week's");
  assert.ok(!home.includes('id="winners"') && !home.includes('winners.js'), 'the winners are not on the homepage (they live on /hall-of-fame/)');
  assert.ok(home.indexOf('<section class="frs-sec"') < home.indexOf('<aside class="rail"') && home.indexOf('</aside>') < home.indexOf('<section class="cats"'), 'on narrow screens it keeps its place between first results and categories');
  const css = home.split(String.fromCharCode(10)).filter(l => l.startsWith('@media (width>=1240px){') || l.startsWith('main.wrap>') || l.startsWith('.rail ') || l.startsWith('.wrap{max-width:none')).join(' ');
  for (const rule of ['main.wrap{display:grid;grid-template-columns:minmax(0,1fr) 360px', 'main.wrap>.rail{grid-column:2;grid-row:1/span 12;position:sticky', '.wrap{max-width:none;padding-left:clamp(24px,3vw,72px);padding-right:clamp(24px,3vw,72px)}', '.hero-sky b,.hero-pad .floor{right:calc(clamp(24px,3vw,72px) + 392px)}']) assert.ok(home.includes(rule), rule);
  assert.ok(css.length > 0);
  assert.ok(!home.includes('main.wrap>.hero,'), 'the hero stays in the main column, so the orbit rings cannot reach past the window edge');
  assert.ok(!/max-width:1[0-9]{3}px\}/.test(home.slice(home.indexOf('@media (width>=1240px){'), home.indexOf('@media (width>=1240px){') + 400)), 'on wide screens the page is not held to a fixed-width column');
  assert.ok(home.includes('main.wrap>.hero{padding-right:100px}'), 'and keeps 100px clear on its right, so the rings stay out of the rail');
  assert.ok(!home.includes('.pstep'), 'the path band does not reuse the podium class');
});

test('phones: a two-line sale bar and a smaller wordmark, the featured tools swipe sideways, categories go two across, the countdown shows inline instead of floating', () => {
  const { HEADER_CSS } = { HEADER_CSS: readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8') };
  assert.ok(HEADER_CSS.includes('@media (max-width:640px){header .brand{font-size:28px;gap:9px}header .brand svg{width:44px;height:44px}.promo-tag{display:none}'));
  const phone = home.slice(home.indexOf('@media (max-width:640px){\n.feat{'));
  for (const rule of ['.feat{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory', '.feat>.ft{flex:0 0 84%;scroll-snap-align:start}', '.cat-row-4{grid-template-columns:repeat(2,minmax(0,1fr))}', '.cat-subs a{white-space:normal;max-width:100%}']) assert.ok(phone.includes(rule), rule);
  assert.ok(home.includes('@media (max-width:560px){.orbit-clock{display:none}}'), 'no floating clock over the text on phones');
  assert.ok(home.includes('.rail-next{display:flex;'), 'the countdown line is inline on phones');
});

// moved 2026-12-25 (the founder's declutter): the top of the page is for visitors, so the bar sits after the categories
test('a slim "Made a free AI tool?" bar sits after the categories: one URL box that sends the link to /submit/, with no claims beyond launching for free', () => {
  const start = home.indexOf('<section class="mkbar"');
  assert.ok(start > home.indexOf('<section class="cats"') && start < home.indexOf('<section class="flow"'));
  const bar = home.slice(start, home.indexOf('</section>', start));
  assert.match(bar, /<form class="mk-form mkbar-form" action="\/submit\/" method="get">/);
  assert.match(bar, /name="url" type="text" inputmode="url"/);
  assert.ok(bar.includes('Made a free AI tool?') && bar.includes('Launch it free'));
  assert.ok(!/guarantee|rank #?1|backlink|sponsor|advert/i.test(bar));
  assert.equal((home.match(/id="mkbar-url"/g) || []).length, 1);
});

test('the homepage says what a check is not (not a security audit) and that category counts overlap', () => {
  assert.match(home, /<p class="trust-note">A documentation check, <b>not a security audit<\/b>/);
  assert.match(home, /<p class="cat-note">A tool can be in more than one category\.<\/p>/);
});

test('on phones the Try: task chips scroll sideways in one row, and the search box says what it does', () => {
  assert.ok(home.includes('placeholder="Search free AI tools"'));
  assert.ok(home.includes('.hsearch .tasks{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-inline:-2px;padding:0 2px 4px}'));
});

test('the homepage lists the same feeds as every other page, so a feed reader finds them from the address people paste', async () => {
  const { FEED_LINKS } = await import('../lib/layout.js');
  for (const line of FEED_LINKS.trim().split('\n')) assert.ok(home.includes(line.trim()), line);
});
