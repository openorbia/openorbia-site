// /privacy/: what OpenOrbia keeps, what it does not, which services see what, and how to have data deleted.
//
// The text was written only from what the code does (schema.sql,
// lib/visitor.js, lib/vote.js, lib/ratelimit.js, lib/email.js, lib/turnstile.js, lib/forms.js, lib/click.js, functions/api/*.js,
// lib/fonts.js: the fonts are served from openorbia.com itself).
// "We don't sell data or show ads" is the founder's policy, not something code can show. When the code changes what is stored or
// sent, change this page and LAST_UPDATED with it; test/privacy.test.js checks the facts it can.

import { esc } from './html.js';
import { layout } from './layout.js';
import { CONTACT_EMAIL, COMMUNITY_OPEN } from './footer.js';

export const LAST_UPDATED = '2026-12-22';

// The cookie line, word for word the same on /privacy/ and /security/ (lib/security.js imports it). Checked against the live site on
// 2026-11-04: no Set-Cookie header on any page, and nothing in the browser's cookies or storage. If Cloudflare ever starts setting a
// bot-protection cookie (__cf_bm, cf_clearance), this becomes: "We don't set cookies. Cloudflare may set a short-lived security
// cookie to protect the site from bots."
export const COOKIE_LINE = 'We don’t set cookies.';
export const WHO_RUNS_IT = 'OpenOrbia is run by Khaja Syed in the United States.';
const updated = new Date(`${LAST_UPDATED}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

const list = items => `<ul class="mk-list">${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
const section = (id, heading, body) => `<section class="hwc-sec" aria-labelledby="${id}-h">\n    <h2 id="${id}-h">${heading}</h2>\n    ${body}\n  </section>`;

export function renderPrivacy() {
  const collect = list([
    '<b>Monday’s launches email.</b> Your email, whether you are a maker or here for free AI tools, your tool’s website if you are a maker and give one, and the country Cloudflare reports for your connection (a country code, not your address). We use it to email you about launches, and to invite makers to launch. If the spam check passes, you get one welcome email. Every email we send has an unsubscribe link; using it deletes your signup.',
    '<b>Tool submissions</b> (<a href="/submit/">Submit a tool</a>). What is in the form when you send it: the tool’s name and link, a one-line description, your name and email, whether it is open source or has a free plan, whether a card is needed, whether it needs a paid service and which, and, if you give them, its license, category, setup, what is free, a logo or image link, an assets link (a folder with your logo and screenshots), the Launch Week you picked, the page where you added our badge and why you built it (shown on your launch page if your tool launches). We also keep a random code for your private status page, which shows only the tool, its week, its status and our note to you, never your name or email. When you paste a link, our server reads that public page (or GitHub’s public information about the repository) to fill in the form; nothing is kept unless you send the form. We use it to check and list your tool, and we send a confirmation to the email you gave.',
    '<b>“Find my free setup” requests</b> (<a href="/request/">Find my free setup</a>). The task you describe, who it is for, the boxes you tick (no install, no card, runs on your computer), your email only if you give one, and whether you agreed that we may publish the question without your email. Each question is also emailed to our own inbox, so we can answer it. If you gave an email, we send a confirmation and write back.',
    '<b>“Did this work for you?”</b> (on each tool page). Your answer, “Got it working” or “Got stuck”, and a short note if you write one. To keep one answer per person per tool without accounts, we keep a scrambled code made from your network address and browser, mixed with a secret and the tool’s name. It cannot be turned back into either. A note appears on the tool page only after we read and approve it, without your name.',
    '<b>Launchpad Boost.</b> When a boost is bought or claimed, we keep the tool’s name on our list, when the spotlight ends and, for a payment, Stripe’s session id. We do not keep your card details. For a free claim, our server reads your tool’s public website or README to find the link to OpenOrbia.',
    '<b>Link clicks.</b> When someone follows a link to a tool, we add one to that tool’s count for the day. Nothing about the person is kept.',
    '<b>Where launch visitors come from.</b> When someone opens a launch page from another site, we add one to that launch’s count for the day under the site’s name (for example X, LinkedIn or a website’s address), and when a maker’s live badge is shown on a website, we count that website’s address. We keep only the site’s name, never the page, and nothing about the person; the counts are deleted after 90 days.',
    '<b>Searches with no match.</b> When a search on the tools page finds no exact match, we count the search words for that day, so we know which tools to add. Words that look like an email address, a link or a long number are never kept, nothing about the person is kept, and the counts are deleted after 90 days.',
    '<b>Help messages</b> (the “Need help?” button on maker pages). Your question, your email so we can reply, and the page you sent it from. It is emailed to our inbox so we can answer by hand.',
    '<b>Listing claims</b> (Claim this listing, on a tool page). Your email, which tool, what you ask us to change if you say, and where we found your link to the tool page. To check a claim our server reads only the tool’s own website and GitHub README already on the listing. Your email is never shown; the tool page shows only “Verified maker”.',
    '<b>Votes.</b> To allow one upvote per launch per week without accounts, we keep a scrambled code made from your network address and browser, mixed with a secret and the Launch Week. It cannot be turned back into either.',
    ...(COMMUNITY_OPEN ? ['<b>Community.</b> Our Community is GitHub Discussions on the same repository. Posting needs a GitHub account, what you post is public, and GitHub’s privacy policy applies. We can remove a post if you ask.'] : []),
  ]);
  const keep = list([
    'Email signups, tool submissions and “Find my free setup” requests stay until you ask us to delete them.',
    'Answers to “Did this work for you?” and their notes stay until you ask us to delete them.',
    'Daily click counts are one number per tool per day, with no personal data.',
    'Vote codes are made fresh for each Launch Week and kept with that launch’s votes. Rate-limit codes expire when their time window ends and are then cleared out.',
  ]);
  const dont = list([
    COOKIE_LINE,
    'We never store your IP address or your browser details (the user agent). Votes, “Did this work for you?” answers and our rate limits only keep a scrambled code (a salted hash), and rate-limit entries expire when their time window ends.',
    'Our server doesn’t send your IP address to the spam check. The check runs in your browser, so Cloudflare sees your connection the way any website does.',
    'We don’t sell your data, and we don’t show third-party ads.',
  ]);
  const services = list([
    '<b>Cloudflare</b> hosts the site and its database. Its Turnstile spam check runs on the forms: it runs in your browser and connects to Cloudflare directly. Cloudflare’s own privacy policy applies to the spam check. Cloudflare Web Analytics counts page visits when it is turned on.',
    '<b>Stripe</b> (payment processing). Paid Launchpad Boost transactions are processed securely through Stripe, on its own pages. OpenOrbia does not store your credit card details; we only retain Stripe session identifiers and transaction metadata required to fulfill and verify your boost.',
    '<b>Hugging Face</b> serves the Whisper speech model on <a href="/try/">Try AI in your browser</a>. Only when you press that demo’s button, your browser downloads the model from Hugging Face directly, so Hugging Face sees that request (your IP address, like any download). The text, audio and results stay on your device; nothing is sent to us or to Hugging Face.',
    '<b>Brevo</b> sends the welcome and confirmation emails, and emails each “Find my free setup” question to our own inbox. It receives your email address and the email we send.',
  ]);

  const body = `<div class="hwc">
  <section aria-labelledby="pv-h">
    <span class="badge"><i></i>Privacy</span>
    <h1 id="pv-h">Privacy, <em>in plain words</em>.</h1>
    <p class="hwc-sub">What OpenOrbia keeps, what it doesn’t, and how to have your data deleted.</p>
    <p>${esc(WHO_RUNS_IT)} Questions: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
  </section>

  ${section('collect', 'What we collect, and why', collect)}

  ${section('dont', 'What we don’t do', dont)}

  ${section('keep', 'How long we keep it', keep)}

  ${section('services', 'Services we use', services)}

  ${section('delete', 'Getting your data deleted', `<p>Email <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> from the address you used, or tell us what you submitted, and we will delete it.</p>`)}

  <p>If this changes, we’ll update this page and the date below.</p>
  <p class="fine">Last updated ${esc(updated)}.</p>
</div>`;
  return layout({
    title: 'Privacy: what OpenOrbia stores and why | OpenOrbia',
    description: 'What OpenOrbia keeps and why, what it never stores (no cookies, no IP addresses), the services it uses, and how to have your data deleted.',
    path: '/privacy/',
    body,
  });
}

export const privacyResponse = () => new Response(renderPrivacy(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
