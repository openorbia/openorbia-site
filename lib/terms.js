// /terms/: the terms for using OpenOrbia and for its one paid service (directory submissions on /directories/), with the refund
// policy as its own section (/terms/#refunds). Added 2026-12-01 after an outside review: the site takes payments through Stripe
// and had no terms page.
//
// A plain-language draft the founder approved writing from what the site already promises; it is not legal advice. Every promise
// about the paid service is read from lib/directories.js (delivery days, the Max guarantee, the refund answer in its FAQ), so the
// two pages cannot disagree. The founder chose to leave out a governing-law clause for now. When a term changes, change LAST_UPDATED.

import { esc } from './html.js';
import { layout } from './layout.js';
import { CONTACT_EMAIL } from './footer.js';
import { NOT_AN_AUDIT } from './how-we-check.js';
import { PLANS, DELIVERY_DAYS, GUARANTEE_LISTINGS, GUARANTEE_DAYS } from './directories.js';

export const TERMS_PATH = '/terms/';
export const REFUNDS_PATH = '/terms/#refunds';
export const LAST_UPDATED = '2026-12-22';
// Who sells the paid service, word for word on this page and next to the payment buttons on /directories/
export const SELLER_LINE = 'Sold by Khaja Syed, a sole proprietor in the United States, trading as OpenOrbia.';

const updated = new Date(`${LAST_UPDATED}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const list = items => `<ul class="mk-list">${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
const section = (id, heading, body) => `<section class="hwc-sec" aria-labelledby="${id}-h" id="${id}">\n    <h2 id="${id}-h">${heading}</h2>\n    ${body}\n  </section>`;
const mail = `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`;

export function renderTerms() {
  const planNames = PLANS.map(p => p.name).join(' and ');   // here, not at load: lib/directories.js imports this file too
  const body = `<div class="hwc">
  <section aria-labelledby="tm-h">
    <span class="badge"><i></i>Terms</span>
    <h1 id="tm-h">Terms, <em>in plain words</em>.</h1>
    <p class="hwc-sub">The rules for using OpenOrbia, and for its paid services.</p>
    <p>${esc(SELLER_LINE)} Questions: ${mail}.</p>
  </section>

  ${section('using', 'Using OpenOrbia', list([
    'OpenOrbia is free to use, with no accounts. Zero pay-to-play rankings. Every tool must pass our free-tier verification before it can ever be listed or featured. No affiliate links.',
    `Each listing is checked against the tool’s official docs on the date it shows. Tools change, so check the tool’s own site before you rely on a fact. ${esc(NOT_AN_AUDIT)}`,
    'The tools we list are made by other people. We link to them, but we don’t run them and aren’t responsible for them. Their own terms apply when you use them.',
    'Please don’t try to break the site, overload it, or game the votes.',
  ]))}

  ${section('launches', 'Submitting a tool and Launch Week', list([
    'Submitting a tool and launching it are free. We decide what is listed, using the rules on <a href="/makers/">For makers</a>, and we may edit a listing so it matches the tool’s official docs.',
    'When you submit, you confirm that the details are true and that you may share them.',
    'Votes follow the rules on <a href="/how-voting-works/">How voting works</a>. We may remove votes or a launch that break them.',
  ]))}

  ${section('paid', 'The directory submission service', `${list([
    `On <a href="/directories/">Launch everywhere</a> you can pay us to submit your product to other directories. There are two plans, ${esc(planNames)}. Each plan’s price and what it includes are shown on that page and at checkout.`,
    `We finish within ${DELIVERY_DAYS.launch} days for Launch and ${DELIVERY_DAYS.max} days for Max, counted from when you confirm your details, and send you a report of every site and its status.`,
    'Each directory decides for itself whether to list you, so no single listing is guaranteed. We never promise a ranking or a search result.',
    `Max comes with a guarantee: at least ${GUARANTEE_LISTINGS} live listings within ${GUARANTEE_DAYS} days, or we keep resubmitting, and if we still can’t, you get a full refund.`,
    'Paying never changes anything on OpenOrbia: not your listing, your launch, your rank or your votes.',
    'Payments are handled by Stripe. We never see your full card number.',
  ])}`)}

  ${section('boost', 'Billing and Boosts', list([
    '<b>Launchpad Boosts and refunds.</b> A Launchpad Boost grants a listed tool 7 consecutive days of featured placement on the OpenOrbia homepage. Payment does not guarantee listing approval. If a tool fails our free-tier re-verification check during its boost window, the promotion will be paused and a full refund issued upon request.',
    'When it is open, the maker of a listed tool can buy a Launchpad Boost for $29, one time, or claim a free anniversary slot while slots last.',
    'The spotlight is labeled Promoted, and comes with a re-check of the listing and a mention in our next weekly newsletter and social roundup.',
    'It never buys approval, a ranking or a vote, and it does not bypass our free-tier check.',
    'Payments are handled by Stripe. We never see your full card number.',
  ]))}

  ${section('refunds', 'Refunds', `${list([
    'Before we start work on your order: a full refund, whenever you ask.',
    'After we start: we resubmit anything that gets stuck instead of refunding, and the Max guarantee still applies.',
    `Max: if you don’t have at least ${GUARANTEE_LISTINGS} live listings within ${GUARANTEE_DAYS} days and we can’t fix that by resubmitting, a full refund.`,
    'Launchpad Boost: a full refund on request if your tool fails our re-check during the boost, or if technical downtime prevents your 7-day placement.',
  ])}
    <p>To ask for a refund, email ${mail} from the address you paid with. Refunds go back to the card you paid with, through Stripe.</p>`)}

  ${section('limits', 'Limits', list([
    'We provide OpenOrbia and its listings as they are, without promises beyond the ones on this page.',
    'For the paid service, the most we owe you is what you paid for it.',
  ]))}

  <p>If these terms change, we’ll update this page and the date below.</p>
  <p class="fine">Last updated ${esc(updated)}.</p>
</div>`;
  return layout({
    title: 'Terms of use and refund policy | OpenOrbia',
    description: 'The terms for using OpenOrbia and its paid directory submission service, with the refund policy, in plain words.',
    path: TERMS_PATH,
    body,
  });
}

export const termsResponse = () => new Response(renderTerms(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
