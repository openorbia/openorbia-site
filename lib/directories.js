// /directories/: OpenOrbia's paid directory submission service. Launching on OpenOrbia stays free; this is a separate, optional
// service where we submit a product to other launch sites and directories for the maker.
//
// The rules that keep it honest (also shown on the page):
// - Paying never changes anything on OpenOrbia: not the listing, the launch, the rank or the votes.
// - Only directories with a free way to submit, each checked on its own submit page (data/directories.json). We never pay a
//   directory's fees, and never promise a directory will accept a product or a ranking or SEO result.
// - A plan is on sale only when the checked list really has that many directories AND the founder has set its Stripe Payment
//   Link. Until then it shows "Opening soon", and while no plan is on sale the page is noindex and out of the sitemap.

import { esc } from './html.js';
import { layout } from './layout.js';
import { CONTACT_EMAIL } from './footer.js';
import DATA from '../data/directories.json' with { type: 'json' };

const SITE = 'https://openorbia.com';
export const DIRECTORIES = DATA.directories;

// The founder's Stripe Payment Links (https://buy.stripe.com/...). Empty until set.
export const PAYMENT_LINKS = { starter: '', pro: '', max: '' };
export const isPaymentLink = u => typeof u === 'string' && /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+$/.test(u);

export const PLANS = [
  { id: 'starter', name: 'Starter', price: 29, size: 50, what: 'The 50 best-fitting directories for your product' },
  { id: 'pro', name: 'Pro', price: 59, size: 100, what: '100 directories, chosen for your product' },
  { id: 'max', name: 'Max', price: 99, size: 200, what: 'Every directory on our checked list (200 or more)' },
];
export const planOnSale = p => DIRECTORIES.length >= p.size && isPaymentLink(PAYMENT_LINKS[p.id]);
export const anyOnSale = () => PLANS.some(planOnSale);
export const DIRECTORY_PATHS = anyOnSale() ? ['/directories/'] : [];

const CATEGORY = { launch: 'Launch sites', ai: 'AI tool directories', startup: 'Startup directories', software: 'Software directories', opensource: 'Open source', dev: 'Developer tools' };
const FREE = { yes: 'Free', wait: 'Free, with a waiting line' };
const ACCOUNT = { none: 'No account', email: 'Email only', account: 'Account needed' };

function plan(p) {
  const onSale = planOnSale(p);
  const button = onSale
    ? `<a class="btn" href="${esc(PAYMENT_LINKS[p.id])}" rel="noopener" target="_blank">Get ${esc(p.name)} ↗</a>`
    : `<span class="btn ghost" aria-disabled="true">Opening soon</span>`;
  return `<div class="dir-plan"><p class="k">${esc(p.name)}</p><p class="dir-price">$${p.price}<span> one time</span></p><p>${esc(p.what)}.</p>${button}</div>`;
}

function catalog() {
  const groups = Object.entries(CATEGORY).map(([key, label]) => [label, DIRECTORIES.filter(d => d.category === key)]).filter(([, list]) => list.length);
  return groups.map(([label, list]) => `<h3>${esc(label)}</h3>
    <ul class="mk-list">${list.map(d => `<li><a href="${esc(d.url)}" rel="noopener" target="_blank"><b>${esc(d.name)}</b></a> · ${esc(FREE[d.free] || d.free)} · ${esc(ACCOUNT[d.account] || d.account)}${d.notes ? ` <span class="tool-note">${esc(d.notes)}</span>` : ''}</li>`).join('')}</ul>`).join('\n    ');
}

export function renderDirectories() {
  const n = DIRECTORIES.length;
  const body = `<div class="hwc">
  <section aria-labelledby="dir-h">
    <span class="badge"><i></i>For makers</span>
    <h1 id="dir-h">Launch <em>everywhere</em>.</h1>
    <p class="hwc-sub">Launching on OpenOrbia is free, and always will be. When you're ready for more, we'll submit your product to other launch sites and directories for you, one by one, following each site's rules.</p>
  </section>

  <section class="hwc-sec" aria-labelledby="plans-h">
    <h2 id="plans-h">Plans</h2>
    <div class="dir-plans">${PLANS.map(plan).join('')}</div>
    <p class="tool-note">One-time payment. Our checked list has ${n} director${n === 1 ? 'y' : 'ies'} today and grows every week; a plan opens once the list is big enough for it.</p>
  </section>

  <section class="hwc-sec" aria-labelledby="rules-h">
    <h2 id="rules-h">Our rules</h2>
    <ul class="mk-list">
      <li><b>Paying never changes anything on OpenOrbia.</b> Not your listing, your launch, your rank or your votes. Launching on OpenOrbia stays free for everyone.</li>
      <li>We only use directories with a free way to submit, and we check each one on its own submit page. We don't pay directory fees, and we don't buy links.</li>
      <li>We submit like a person would, following each site's rules. Directories decide for themselves, so we can't promise any site will list you, and we don't promise rankings or SEO results.</li>
      <li>Some directories send you an email to confirm, or ask you to claim the listing. We'll tell you which ones.</li>
    </ul>
  </section>

  <section class="hwc-sec" aria-labelledby="how-h">
    <h2 id="how-h">How it works</h2>
    <ul class="mk-list">
      <li>Choose a plan and pay with Stripe. At checkout you give us your product's name, website and a contact email.</li>
      <li>We email you within 2 working days to confirm your description, logo and screenshots.</li>
      <li>We submit your product and send you a report: each directory, the date, and its status (listed, waiting, or declined).</li>
      <li>Questions first? Email <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</li>
    </ul>
  </section>

  <section class="hwc-sec" aria-labelledby="list-h">
    <h2 id="list-h">The directories we use</h2>
    <p>Each one checked on its own submit page. The list is public, so you can also submit yourself, for free.</p>
    ${catalog()}
  </section>

  <p class="back"><a href="/submit/">Launch on OpenOrbia, free →</a> · <a href="/makers/">For makers</a></p>
</div>`;
  return layout({
    title: 'Launch everywhere: directory submission for makers | OpenOrbia',
    description: 'Launching on OpenOrbia is free. Our optional service submits your product to checked launch sites and directories, following each site’s rules.',
    path: '/directories/',
    body,
    noindex: !anyOnSale(),
  });
}

export const directoriesResponse = () => new Response(renderDirectories(), {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
