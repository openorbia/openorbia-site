// /makers/: what makers get, the listing rules, the launch checklist and how to submit. Same shell as the other server-rendered pages.

import { esc } from './html.js';
import { layout } from './layout.js';
import { windowRange } from './voting-window.js';
import { launchDay, launchOpensAt, assetDeadlineAt, lineupAnnouncedAt, weekdayLabel, dayLabelLong } from './time.js';

// The first launch week whose asset deadline (7 days before its Monday) is still ahead, as YYYY-MM-DD, worked out from the launch clock
// (Central) so the page never shows a date that has passed.
export function nextOpenLaunchDate(now = Date.now()) {
  const [y, m, d] = launchDay(now).split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();   // 0 = Sunday
  let add = (8 - dow) % 7 || 7;                               // days to the next Monday
  for (let i = 0; i < 6; i++, add += 7) {
    const t = new Date(Date.UTC(y, m - 1, d + add));
    const date = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
    if (assetDeadlineAt(date) > now) return date;
  }
  return '';
}

// The site's own form. (Until 2026-12-01 this was the GitHub issue form, but the repository is private, so visitors got a 404.)
const SUBMIT_URL = '/submit/';
const EMAIL = 'launch@openorbia.com';

const list = items => `<ul class="mk-list">${items.map(i => `<li>${i}</li>`).join('')}</ul>`;

// The "Featured on OpenOrbia" badge: two looks (static files in public/badge/), each with Markdown and HTML to paste
const BADGE_SITE = 'https://www.openorbia.com';
export const BADGES = [
  { key: 'dark', title: 'Dark badge', file: 'featured-dark.svg', panel: 'mk-panel-dark' },
  { key: 'light', title: 'Light badge', file: 'featured-light.svg', panel: 'mk-panel-light' },
].map(b => ({
  ...b,
  markdown: `[![Featured on OpenOrbia](${BADGE_SITE}/badge/${b.file})](${BADGE_SITE}/)`,
  html: `<a href="${BADGE_SITE}/"><img src="${BADGE_SITE}/badge/${b.file}" alt="Featured on OpenOrbia" width="193" height="56"></a>`,
}));

const snippet = (label, text) => `<div class="mk-snip"><span class="mk-snip-l">${esc(label)}</span><pre class="mk-code" tabindex="0" aria-label="${esc(label)}"><code>${esc(text)}</code></pre><button class="copy" type="button" data-copy="${esc(text)}" data-copied="Copied">Copy</button></div>`;
const badgeCard = b => `<li class="mk-badge"><h3>${esc(b.title)}</h3><div class="${b.panel}"><img src="/badge/${esc(b.file)}" alt="Featured on OpenOrbia badge, ${esc(b.key)} version" width="193" height="56"></div>${snippet('Markdown', b.markdown)}${snippet('HTML', b.html)}</li>`;

export function renderMakers(now = Date.now()) {
  const next = nextOpenLaunchDate(now);
  const nl = next ? launchOpensAt(next) : NaN;
  const get = [
    ['A launch page', 'Your own page with your logo, screenshots, description, free facts and your story.'],
    ['Community upvotes', 'People vote for their favorites during Launch Week. One upvote per launch for the whole week.'],
    ['A feature', 'Launches are shared on LinkedIn and X and in our newsletter.'],
    ['All of it free', 'No fees to launch, no paid rankings, no trial. Ever.'],
  ];
  const rules = [
    'An open-source license, or a real free plan. No trials and no credit card. A tool that only works with a paid service, such as a paid AI plan, is labeled “Needs paid service” and hidden while Runs free is on.',
    'Updated in the last 6 months.',
    'AI is a core part of the tool, not a side feature.',
  ];
  const facts = [
    ["What's free", 'what you can use at no cost, and the limits'],
    ['Card required', 'yes or no'],
    ['Where your data goes', 'your computer, your server, or the vendor cloud'],
    ['Setup', 'in the browser, a desktop app, or install and self-host'],
    ['The catch', 'one short, honest line'],
    ['Last checked', 'the date we last checked it'],
  ];
  // Launch Week dates, all worked out from the launch date (lib/time.js)
  // generic wording, so the page never goes stale as launch weeks pass: the dates are the same every week
  const dates = [
    ...(next ? [
      ['Next Launch Week for new makers', dayLabelLong(nl)],
      ['Assets due', `${weekdayLabel(assetDeadlineAt(next))}: logo, screenshots, description and your story`],
      ['Lineup announced', weekdayLabel(lineupAnnouncedAt(next))],
    ] : [
      ['Assets due', 'One week before your launch day: logo, screenshots, description and your story'],
      ['Lineup announced', 'The Wednesday before launch day'],
    ]),
    ['Voting', windowRange()],
  ];
  const after = [
    'We check your tool against its official docs: license, free plan, card, data and recent activity.',
    'If we invited you, replying to our email is all it takes. If you submit yourself, we confirm you’re the maker before your launch, usually with a single reply.',
    'We reply within 2 days with a decision or any questions.',
    'Once it is accepted, send your launch assets by the deadline below, and we set up your launch page for your Launch Week.',
  ];
  const checklist = [
    'Logo, 512px square',
    'Tagline, up to 60 characters',
    'Description, 2 to 3 sentences',
    '3 to 5 screenshots of the product itself, not its GitHub page',
    'Optional: a 60-second video or GIF',
    'Links: website and source code',
    'Your name and handles',
    'Your maker story: why you built it',
  ];
  const body = `<div class="mk">
  <section class="mk-hero" aria-labelledby="mk-h">
    <span class="badge"><i></i>For makers</span>
    <h1 id="mk-h">Launch your free AI tool, <em>for free</em>.</h1>
    <p class="mk-sub">OpenOrbia is a weekly launch platform for free AI tools: open source, or a real free plan with no trial and no card to sign up. Any paid service a tool needs is shown up front. Here is what you get, what we look for, and how to submit.</p>
    <div class="lw-actions"><a class="btn pri" href="${esc(SUBMIT_URL)}">Submit a tool</a><a class="btn ghost" href="mailto:${EMAIL}">Email ${EMAIL}</a></div>
  </section>

  <section class="mk-sec" aria-labelledby="get-h">
    <h2 id="get-h">What makers get</h2>
    <ul class="mk-cards">${get.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ul>
  </section>

  <section class="mk-sec" aria-labelledby="rules-h">
    <h2 id="rules-h">Listing rules</h2>
    ${list(rules.map(esc))}
    <p class="mk-note"><a href="/how-we-check/">How we check tools</a> explains every rule and every fact in detail.</p>
  </section>

  <section class="mk-sec" aria-labelledby="facts-h">
    <h2 id="facts-h">Free facts we show</h2>
    <p class="mk-note">Every launch page shows a short box of facts, so people see exactly what they get.</p>
    <dl class="mk-facts">${facts.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>
  </section>

  <section class="mk-sec" aria-labelledby="check-h">
    <h2 id="check-h">Launch checklist</h2>
    ${list(checklist.map(esc))}
  </section>

  <section class="mk-sec" aria-labelledby="badge-h">
    <h2 id="badge-h">Featured on OpenOrbia badge</h2>
    <p class="mk-note">Every launch is featured on OpenOrbia from its launch day. Show it off: your maker kit has the badge ready to paste into your README or website. It links to openorbia.com.</p>
    <ul class="mk-badges">${BADGES.map(badgeCard).join('')}</ul>
  </section>

  <section class="mk-sec" aria-labelledby="live-h">
    <h2 id="live-h">Live badge</h2>
    <p class="mk-note">From the day your Launch Week lineup is announced, your maker kit also has a live badge. Paste it once: it shows your launch date, then your live rank and upvotes while voting is open, then your final result. It never asks anyone to upvote.</p>
  </section>

  <section class="mk-sec" aria-labelledby="next-h">
    <h2 id="next-h">After you submit</h2>
    ${list(after.map(esc))}
    <p class="mk-note mk-fair">No paid queue-skipping and no paid ranks: every launch gets the same treatment. The one paid spot, the labeled Promoted row on the homepage, never changes a rank or a vote (<a href="/about/#paid-h">what's paid, and what isn't</a>).</p>
    <p class="pledge">Zero pay-to-play rankings. Every tool must pass our free-tier verification before it can ever be listed or featured. No affiliate links.</p>
  </section>

  <section class="mk-sec" aria-labelledby="kit-h">
    <h2 id="kit-h">Your maker kit</h2>
    <p class="mk-note">A page just for your launch, with your launch link, ready-to-post text for X and LinkedIn, the "Featured on OpenOrbia" badge and the key dates. You get it as soon as your launch page is set up from your assets, before launch day: it is linked from your launch page as "Maker kit".</p>
    <p class="mk-note">Posting your launch elsewhere? Tag those links with our free <a href="/tools/utm-builder/">UTM link builder</a>, so your analytics shows which post sent each visitor. It runs in your browser and sends nothing.</p>
    <p class="mk-note">Want to launch on other sites too? See <a href="/directories/">the directories we've checked</a>, free to submit to yourself, or let us submit for you with our optional paid service. It never changes anything about your launch on OpenOrbia.</p>
  </section>

  <section class="mk-sec mk-week" aria-labelledby="week-h">
    <h2 id="week-h">Every Launch Week</h2>
    <p class="mk-when">A new Launch Week starts every Monday</p>
    <dl class="mk-dates">${dates.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>
    <p class="mk-note">Launch Week makers in security and AI are featured in Khaja's Cyber Chronicle newsletter.</p>
  </section>

  <section class="cta" aria-labelledby="mk-cta-h">
    <div>
      <h2 id="mk-cta-h">Ready to <span class="grad">launch</span>?</h2>
      <p>Submit your tool with our form, or write to us.</p>
      <div class="contact"><code id="mk-mail">${EMAIL}</code><button class="copy" type="button" data-copy="${EMAIL}" data-copied="Copied">Copy</button></div>
      <p class="mk-ask">Questions? Email Khaja, OpenOrbia's founder, at <a href="mailto:hello@openorbia.com">hello@openorbia.com</a>.</p>
    </div>
    <div class="lw-actions"><a class="btn pri" href="${esc(SUBMIT_URL)}">Submit a tool</a><a class="btn ghost" href="mailto:${EMAIL}">Email ${EMAIL}</a></div>
  </section>
</div>`;
  return layout({
    title: 'For makers: launch your free AI tool | OpenOrbia',
    description: 'What makers get on OpenOrbia: the listing rules, the launch checklist and how to submit. A new Launch Week starts every Monday.',
    path: '/makers/',
    body,
  });
}

export const makersResponse = () => new Response(renderMakers(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
