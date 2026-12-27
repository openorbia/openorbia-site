// /how-we-check/: the listing rules, what each Free fact means, how often we recheck, what "Not confirmed" means,
// how to ask for a correction, and how the founder's own tools are treated.

import { esc } from './html.js';
import { layout } from './layout.js';
import { TOOLS } from '../public/assets/tools.js';
import { dueList } from './recheck.js';

const EMAIL = 'launch@openorbia.com';

// How often tools are checked again (the wording is the founder's)
// The five checks every tool gets (shown here and on /about/)
export const CHECKS = [
  ['License.', 'We check the real license and any usage restrictions.'],
  ['Free plan.', 'We check pricing, limits and whether a card is needed for the free part.'],
  ['Dependencies.', 'We note paid API keys, hosting or model requirements the docs name.'],
  ['Privacy.', 'We record where your data goes, as the official docs describe it.'],
  ['Maintenance.', 'We check recent activity and record the date we last checked.'],
];
export const checksListHtml = () => `<ol class="mk-list hwc-steps">${CHECKS.map(([b, t]) => `<li><b>${b}</b> ${t}</li>`).join('\n      ')}</ol>`;
export const RECHECK_POLICY = "We check every tool's activity and license every month, and recheck the full Free facts at least every 3 months. Each card shows its last-checked date.";

// What the checks cover, and that they are not a security audit: on this page, on every tool page and in /llms.txt
export const NOT_AN_AUDIT = "Our checks cover the license, pricing, setup and where your data goes, read from each tool's official docs. They are not a security audit: we don't review a tool's code or dependencies for vulnerabilities or malware. Before you run a tool, especially one that installs with a script, downloads programs or model files, or scans and attacks systems, review it yourself and try it somewhere isolated first.";
export const NOT_AN_AUDIT_SHORT = "Not a security audit: we check facts from the docs, not the code. Review a tool before you run it.";

const list = items => `<ul class="mk-list">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;

// "Right now": how many listed tools are inside the 3-month window, counted at render time, so the page never overstates it
export function recheckNow(tools = TOOLS, now = Date.now()) {
  const overdue = dueList(tools, now, -1).length;
  return overdue
    ? `Right now ${tools.length - overdue} of ${tools.length} tools are inside that window, and ${overdue} ${overdue === 1 ? 'is' : 'are'} being re-checked.`
    : `Right now all ${tools.length} tools were checked in the last 3 months. A weekly reminder lists any tool that comes due, so none is missed.`;
}

export function renderHowWeCheck(now = Date.now()) {
  const rules = [
    'An open-source license, or a real free plan. No trials and no credit card needed for the free part. A tool that only works with a paid service, such as a paid AI plan, is labeled “Needs paid service” and hidden while Runs free is on.',
    'Updated in the last 6 months.',
    'AI is a core part of the tool, not a side feature.',
  ];
  const facts = [
    ['Free tier', 'What you can use at no cost, and the main limits.'],
    ['Card required', 'Whether you need a payment card to use the free part: Yes, No, or Not confirmed.'],
    ['Your data', 'Where your data goes: it runs on your computer, on your own server, or in the vendor\'s cloud.'],
    ['Paid parts', 'Anything that costs money for the tool to be useful, such as a paid AI API: None, Optional (it works free and a paid service is one choice), or Required. Tools where a paid part is required are labeled "Needs paid service" and hidden while Runs free is on.'],
    ['Setup', 'How you get started: in the browser and ready to use, as a desktop app, or by installing and self-hosting it.'],
    ['The catch', 'One short, honest line about the biggest limit or trade-off.'],
    ['Facts checked', 'The date we last confirmed these facts against the official docs.'],
  ];
  const defs = `<dl class="hwc-defs">${facts.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`;

  const body = `<div class="hwc">
  <section aria-labelledby="hwc-h">
    <span class="badge"><i></i>Our method</span>
    <h1 id="hwc-h">How we <em>check</em> tools.</h1>
    <p class="hwc-sub">Every tool is checked against its official docs, and every page says when. Here is what we look for and what each fact means.</p>
  </section>

  <section class="hwc-sec" aria-labelledby="rules-h">
    <h2 id="rules-h">Listing rules</h2>
    ${list(rules)}
  </section>

  <section class="hwc-sec" aria-labelledby="how-h">
    <h2 id="how-h">How we check</h2>
    <p>We read the tool's license, its documentation and pricing, and its recent activity, then write down what a new user would actually get for free. If a repository is archived, has had no commits in 6 months, or has changed its license, the tool is reviewed and may be removed.</p>
    <p>A tool never pays to be listed.</p>
    ${checksListHtml()}
  </section>

  <section class="hwc-sec" aria-labelledby="scope-h">
    <h2 id="scope-h">What our checks don't cover</h2>
    <p>${esc(NOT_AN_AUDIT)}</p>
    <p>For open-source tools, a tool page may also show the tool's <a href="https://scorecard.dev/" target="_blank" rel="noopener">OpenSSF Scorecard</a> score: an automated rating (0 to 10) from the Open Source Security Foundation of how the project is maintained, such as code review, pinned dependencies and a security policy. It comes from outside OpenOrbia, refreshed weekly. It is not an audit, it isn't our check, and a high score doesn't mean a tool is safe to use.</p>
  </section>

  <section class="hwc-sec" aria-labelledby="facts-h">
    <h2 id="facts-h">What each fact means</h2>
    ${defs}
  </section>

  <section class="hwc-sec" aria-labelledby="often-h">
    <h2 id="often-h">How often we recheck</h2>
    <p>${esc(RECHECK_POLICY)}</p>
    <p>${esc(recheckNow(TOOLS, now))}</p>
  </section>

  <section class="hwc-sec" aria-labelledby="nc-h">
    <h2 id="nc-h">What "Not confirmed" means</h2>
    <p>"Not confirmed" means we could not verify that fact from the tool's public documentation. It does not mean the answer is yes or no. Check the tool's own site before you sign up, and tell us if you know the answer.</p>
  </section>

  <section class="hwc-sec" aria-labelledby="fix-h">
    <h2 id="fix-h">Asking for a correction</h2>
    <p>If a fact is wrong or out of date, email <a href="mailto:${EMAIL}">${EMAIL}</a> with the tool's name and what should change. A link to the tool's docs or pricing page helps. We update the page and its "Last checked" date once we have verified the change. Makers can use the same address to claim their listing.</p>
  </section>

  <section class="hwc-sec" aria-labelledby="founder-h">
    <h2 id="founder-h">Tools built by our founder</h2>
    <p>OpenOrbia's founder has built a tool that is listed on OpenOrbia. It is labeled "Built by Khaja Syed, OpenOrbia's founder" wherever it appears, it follows the same rules as every other tool, and it is kept off the Launch Week leaderboard.</p>
  </section>

  <section class="hwc-sec" aria-labelledby="tested-h">
    <h2 id="tested-h">"Docs checked" and "Hands-on tested"</h2>
    <p>"Docs checked" with a date is on every listed tool: the day we last checked its facts against its official docs. "Hands-on tested" appears only on a tool we have actually run ourselves, with the date we ran it. It is separate from upvotes, and most tools do not have it.</p>
    <ul class="mk-list hwc-levels">
      <li><b>Docs checked</b> (every listed tool): we read the official docs, license and pricing and recorded what they say.</li>
      <li><b>Hands-on tested</b> (only some tools): we ran the tool ourselves, and the page says when.</li>
      <li><b>Security audited</b> (none): not part of our standard verification. A tool is never described as audited by us.</li>
    </ul>
  </section>

  <section class="hwc-sec" aria-labelledby="money-h">
    <h2 id="money-h">Money and promotion</h2>
    <p class="pledge">Zero pay-to-play rankings. Every tool must pass our free-tier verification before it can ever be listed or featured. No affiliate links.</p>
    <p>If OpenOrbia ever takes a sponsor, it will never appear in listings, the Finder, launches or rankings, and it will always be labeled Sponsor.</p>
    <h3 id="promoted-h">How Promoted Launches Work</h3>
    <p>Listed free or open-source tools may optionally claim or purchase a 7-day Launchpad Boost to appear in the top spotlight row on our homepage. Every promoted tool must pass the exact same free-tier check as standard listings, is clearly labeled Promoted, and never influences our editorial rankings or check results. <a href="/about/#paid-h">What's paid, and what isn't</a>.</p>
  </section>

  <p class="back"><a href="/tools/">← Browse all tools</a> · <a href="/makers/">For makers</a></p>
</div>`;
  return layout({
    title: 'How we check free AI tools against their docs | OpenOrbia',
    description: 'How OpenOrbia checks free AI tools: the listing rules, what each Free fact means, how often we recheck, and how to ask for a correction.',
    path: '/how-we-check/',
    body,
  });
}

export const howWeCheckResponse = () => new Response(renderHowWeCheck(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
