// /faq/: the questions people ask about OpenOrbia, answered in the same words as the pages that own each rule (how we check,
// how voting works, for makers), with FAQPage structured data so search engines can show them.

import { esc } from './html.js';
import { layout } from './layout.js';
import { FIRST_LAUNCH_WEEK } from './site.js';
import { windowSentence } from './voting-window.js';
import { RECHECK_POLICY } from './how-we-check.js';
import { CONTACT_EMAIL, FOUNDER } from './footer.js';

const LAUNCH_EMAIL = 'launch@openorbia.com';
const SITE = 'https://www.openorbia.com';
const firstLaunch = new Date(`${FIRST_LAUNCH_WEEK.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// [question, answer]. An answer is a list of paragraphs; [text, href] in a paragraph is a link.
export const FAQ = [
  ['What is OpenOrbia?', [
    ['OpenOrbia is a free AI tools discovery platform that verifies what is genuinely free, explains the limitations, and gives makers a free place to launch their AI products. Every tool is open source or has a real free plan with no trial and no card to sign up, and the catch and any paid service the tool needs are shown up front. Discovery comes first; Launch Week, where new free tools launch every Monday, comes second.'],
    ['Every tool is checked against its official docs, and each listing shows what is free, the catch, the setup and where your data goes.'],
  ]],
  ['Is OpenOrbia free?', [
    ['Yes. Browsing is free and launching a tool is free. There are no paid rankings: nobody can pay to be listed or ranked higher. A listed tool that passed our check can pay for, or claim, a 7-day homepage spotlight labeled Promoted when Launchpad Boost is open.'],
    ['"Free" describes what a tool gives you, not that it costs nothing in every case: a free tier can have usage limits, and some tools have optional paid features. Each listing shows the free part, the limits and any paid dependency before you click.'],
  ]],
  ['Who founded OpenOrbia?', [
    [`OpenOrbia was founded by ${FOUNDER.name} in 2026. More about who runs it and how to reach us is on the `, ['About page', '/about/'], '.'],
  ]],
  ['Does OpenOrbia have an API?', [
    ['Yes. Every tool listed on OpenOrbia, with its checked facts, is one free, read-only JSON file: no key, no sign-up. There is also an MCP server for AI assistants. Both are on the ', ['developers page', '/developers/'], '.'],
    ['Every listing and every change to it is also published, dated, as open data in the ', ['Free AI Index', '/free-ai-index/'], '.'],
  ]],
  ['Is OpenOrbia charging makers?', [
    ['No. Launching on OpenOrbia is free and always will be. Separately, we offer an optional service on the ', ['directories page', '/directories/'], ' that submits your product to other launch sites and directories. You never need it, and it does not affect your OpenOrbia listing, launch eligibility, ranking or votes.'],
  ]],
  ['Can a paid tool launch?', [
    ['Only if its free part is real: an open-source license or a free plan with no trial and no credit card needed for that free part. A product that is only a paid plan or a time-limited trial is not listed and cannot launch in Launch Week. A tool that is open source but needs a paid service to work can be listed, and is labeled "Needs paid service".'],
  ]],
  ['Are tools security verified?', [
    ["No. \"Checked\" means we read a tool's official docs, license and pricing and recorded what they say. It is not a security audit, and we do not test or certify a tool's code. Run security tools only where you are allowed to, and review any software before you install it. ", ["What our checks don't cover", '/how-we-check/#scope-h'], '.'],
  ]],
  ['Which tools can be listed?', [
    ['A tool needs an open-source license or a real free plan, with no trial and no credit card needed for the free part. It must have been updated in the last 6 months, and AI must be a core part of it, not a side feature. ', ['How we check tools', '/how-we-check/'], '.'],
  ]],
  ['Does open source mean free to run?', [
    ['Not always. Some open-source tools need a paid service to work, such as a paid AI API key. Those are labeled "Needs paid service" and the Runs free filter on ', ['All tools', '/tools/'], ' hides them.'],
  ]],
  ['What is the difference between "checked against docs" and "Hands-on tested"?', [
    ['Every tool\'s facts are checked against its official docs and pricing. "Hands-on tested" is a separate badge that appears only on a tool we have actually run ourselves, and most tools do not have it.'],
  ]],
  ['How often are the facts checked?', [
    [RECHECK_POLICY],
  ]],
  ['When are launches?', [
    [`Every week has a launch day on Monday. ${windowSentence()} Launch Week 1 started ${firstLaunch}, and a new Launch Week starts every Monday.`],
  ]],
  ['How does voting work?', [
    ['You can upvote each launch once per week, with no sign-in. To stop repeat votes without accounts or cookies, we combine your network address and browser into a scrambled code that cannot be turned back into either, and we never store your IP address. ', ['How voting works', '/how-voting-works/'], '.'],
  ]],
  ['How do I launch my tool?', [
    ['Use the ', ['Submit a tool', '/submit/'], ' form. We check your facts against your docs before anything is listed, then your tool gets its own page and a Launch Week. ', ['For makers', '/makers/'], ' has the checklist.'],
  ]],
  ['I found a wrong fact. How do I report it?', [
    ['Email ', [LAUNCH_EMAIL, `mailto:${LAUNCH_EMAIL}`], ' with the tool\'s name and what should change. A link to the tool\'s docs or pricing page helps. We update the page and its "Last checked" date once we have verified the change.'],
  ]],
  ['I make a tool on the list. Can I claim the listing?', [
    ['Yes. Use "Claim this listing" at the bottom of its tool page: link to the page from your site or README and it shows Verified maker. Or email ', [LAUNCH_EMAIL, `mailto:${LAUNCH_EMAIL}`], '.'],
  ]],
  ['Does OpenOrbia list its founder\'s own tools?', [
    ['Yes, under the same rules as every other tool. They are labeled "Built by Khaja Syed, OpenOrbia\'s founder" wherever they appear, and kept off the Launch Week leaderboard and the featured spots.'],
  ]],
  ['What data does OpenOrbia keep?', [
    ['No cookies. Votes use a one-way scrambled code made from your network address and browser, which cannot be turned back into either; your network address and browser are never stored raw. Clicks are counted per tool per day: following a tool link adds one to that tool\'s count for the day. The forms store what you type in them.'],
  ]],
  ['How do I contact OpenOrbia?', [
    ['For questions and ideas: ', [CONTACT_EMAIL, `mailto:${CONTACT_EMAIL}`], '. For launches and corrections: ', [LAUNCH_EMAIL, `mailto:${LAUNCH_EMAIL}`], '.'],
  ]],
];

const html = part => (Array.isArray(part) ? `<a href="${esc(part[1])}">${esc(part[0])}</a>` : esc(part));
const text = part => (Array.isArray(part) ? part[0] : part);
const slug = q => q.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);

// FAQPage structured data: every question and its answer as plain text
export function faqJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    url: `${SITE}/faq/`,
    mainEntity: FAQ.map(([q, paras]) => ({
      '@type': 'Question', name: q,
      acceptedAnswer: { '@type': 'Answer', text: paras.map(p => p.map(text).join('')).join(' ') },
    })),
  };
}

export function renderFaq() {
  const items = FAQ.map(([q, paras]) => `<details class="faq-q" id="${slug(q)}"><summary>${esc(q)}</summary><div class="faq-a">${paras.map(p => `<p>${p.map(html).join('')}</p>`).join('')}</div></details>`).join('\n    ');
  // < is escaped so nothing in an answer can close the script element
  const ld = JSON.stringify(faqJsonLd(), null, 2).replace(/</g, '\\u003c');
  const body = `<div class="hwc">
  <section aria-labelledby="faq-h">
    <span class="badge"><i></i>FAQ</span>
    <h1 id="faq-h">Questions, <em>answered</em>.</h1>
    <p class="hwc-sub">What OpenOrbia is, how tools are checked, how launches and voting work, and how to reach us.</p>
  </section>

  <section class="faq" aria-label="Questions">
    ${items}
  </section>

  <section class="faq-more" aria-labelledby="more-h">
    <h2 id="more-h">Still have a question?</h2>
    <p>Write to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
  </section>
</div>
<script type="application/ld+json">
${ld}
</script>`;
  return layout({
    title: 'FAQ: free AI tools, Launch Week and voting | OpenOrbia',
    description: 'Answers about OpenOrbia: what is free, which tools can be listed, how facts are checked, how launches and voting work, and how to contact us.',
    path: '/faq/',
    body,
  });
}

export const faqResponse = () => new Response(renderFaq(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
