// /partners/: the OpenOrbia Transparency Partner program (founder's request, 2026-12-26). AI makers can help keep their listing right:
// confirm pricing, send corrections and updated docs, show the Transparency Badge, and take part in the research. It reuses what
// already exists (the maker claim at /claim/<slug>/, corrections by email, the per-tool change feed, the badge on /embed/) and adds
// one thing in writing: taking part never influences a result. Free, with no partner list, label or ranking advantage.

import { esc } from './html.js';
import { layout } from './layout.js';

export const PARTNERS_PATH = '/partners/';

// The independence rules, shown on the page and checked by test/partners.test.js
export const INDEPENDENCE = [
  'Taking part is free, and never changes a check result, a rank, a vote, a badge or a research number.',
  'A fact changes only when the tool\'s own public pages or docs show it. A maker\'s message alone is not enough: we re-check the docs.',
  'Partners and non-partners are checked the same way, on the same schedule.',
  'A correction a maker asks for is shown on Price Watch like any other change, with the old and new wording.',
  'There is no partner list, partner label or partner ranking, so taking part never looks like an endorsement.',
  'We may decline a correction the docs don\'t support, and we say why.',
];

export function renderPartners() {
  const step = (h, p) => `<li><b>${h}</b> ${p}</li>`;
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>For AI makers</span>
  <h1>Transparency <em>Partners</em></h1>
  <p>Help keep your tool's listing right. Confirm your pricing, send corrections and updated docs, show what we verified, and take part in our research. It's free, and it never buys a better result.</p>
</section>
<section class="about" aria-labelledby="pt-do-h">
  <h2 id="pt-do-h">What you can do</h2>
  <ol>
    ${step('Claim your listing.', 'Open your tool\'s OpenOrbia page and use "Claim this listing" (the address is <code>/claim/your-tool/</code>). We confirm it\'s yours by a link to your tool page from your website or README.')}
    ${step('Confirm or correct your pricing.', 'Send the official page that shows your free plan, card requirement or paid services to <a href="mailto:launch@openorbia.com?subject=Listing%20correction">launch@openorbia.com</a>, or add a note when you claim. We re-check it against your docs.')}
    ${step('Send updated docs.', 'Changed your pricing or license? Send the link when it goes live, so our listing catches up quickly instead of at the next scheduled re-check.')}
    ${step('Show what we verified.', 'Tools that meet the Verified Free standard can put the <a href="/embed/#trust-badge">Transparency Badge</a> on their site. It shows the verified facts and when the verification runs out.')}
    ${step('Take part in the research.', 'Get alerts when your listing changes from your tool page\'s feed, and tell us when a finding about your category misses something. See <a href="/research/">OpenOrbia Research</a> and the <a href="/price-watch/">monthly reports</a>.')}
  </ol>
</section>
<section class="about" aria-labelledby="pt-ind-h">
  <h2 id="pt-ind-h">Independence, in writing</h2>
  <ul>${INDEPENDENCE.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
  <p class="tool-note">How every tool is checked: <a href="/how-we-check/">How we check</a>. What is paid on OpenOrbia, and what can never be bought: <a href="/about/#paid-h">What's paid, and what isn't</a>.</p>
</section>
<section class="about cat-more" aria-labelledby="pt-start-h">
  <h2 id="pt-start-h">Start</h2>
  <p>Not listed yet? <a href="/submit/">Launch your tool for free</a>. Already listed? Find it on <a href="/tools/">All tools</a> and claim it. Questions: <a href="mailto:launch@openorbia.com">launch@openorbia.com</a>.</p>
</section>`;
  return layout({
    title: 'Transparency Partners for AI makers | OpenOrbia',
    description: 'AI makers can confirm pricing, correct listings, send updated docs and show verified badges on OpenOrbia. Free, and it never changes a check result.',
    path: PARTNERS_PATH,
    body,
  });
}

export const partnersResponse = () => new Response(renderPartners(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
