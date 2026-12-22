// /boost/: the Launchpad Boost card. Server-rendered, so the free spots left are the database's own count. 404 unless BOOST_ENABLED
// is "1" (lib/boost.js). public/assets/boost.js sends the form and copies the badge snippet.

import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { boostEnabled, eligibleTool, eligibleTools, freeSpotsLeft, BOOST_DAYS } from './boost.js';

export const BADGE_SNIPPET = '<a href="https://www.openorbia.com/" rel="sponsored">Verified Free on OpenOrbia</a>';

const BENEFITS = [
  `${BOOST_DAYS}-day spotlight at the top of the OpenOrbia homepage, labeled Promoted`,
  'Priority manual re-check of your listing (under 12 hours)',
  'A mention in our weekly newsletter and our X and LinkedIn posts, marked as promoted',
];

export function renderBoost({ spots, siteKey = '', selected = '', paid = false }) {
  const free = spots > 0;
  const options = eligibleTools().map(t => `<option value="${esc(t.slug)}"${t.slug === selected ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
  const offer = `<form class="form" id="boost-form" data-mode="${free ? 'free' : 'paid'}" novalidate>
    ${free ? '<span class="badge"><i></i>🎉 1-Month Anniversary Gift: First 25 Founders Get Boost FREE</span>' : ''}
    <p class="boost-price">${free ? `<s>$29</s> <b>$0</b> <span>(${spots} ${spots === 1 ? 'spot' : 'spots'} left)</span>` : '<b>$29</b> <span>one-time</span>'}</p>
    <ul class="mk-list">${BENEFITS.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
    <div class="ff"><label for="tool_id">Your listed tool</label><select id="tool_id" name="tool_id" required><option value="">Choose a tool</option>${options}</select>
    <p class="ff-hint">Not on the list yet? <a href="/submit/">Submit it first</a>. A boost starts only for a listed tool.</p></div>
    ${free ? `<div class="ff"><p class="ff-hint">Add this to your site footer (or your GitHub README). We check that it is there.</p>
    <pre class="boost-snip"><code id="boost-snippet">${esc(BADGE_SNIPPET)}</code></pre><button class="btn ghost" type="button" id="boost-copy">Copy snippet</button>
    <label class="check"><input type="checkbox" id="badge" name="badge"> I have added the 'Verified Free on OpenOrbia' badge to my site footer</label></div>` : ''}
    <div class="cf-turnstile" data-sitekey="${esc(siteKey)}" data-theme="dark"></div>
    <div class="form-actions"><button class="btn pri" type="submit" id="boost-btn">${free ? 'Claim free boost' : 'Pay $29 with Stripe'}</button></div>
    <p class="form-msg" id="boost-msg" role="status" aria-live="polite"></p>
    <p class="fine">A boost buys the labeled spotlight and mentions above. It never changes a listing's facts, ranking, votes or Verified Free status.</p>
  </form>`;
  const body = `<div class="hwc"><header class="hwc-head"><span class="badge"><i></i>For makers</span><h1>Launchpad <em>Boost</em>.</h1>
  <p class="hwc-sub">Put your listed free tool in the homepage spotlight for ${BOOST_DAYS} days.</p></header>
  ${paid ? '<p class="form-msg ok" role="status">Payment received, thank you. Your tool appears in the spotlight within a few minutes.</p>' : ''}
  <div class="boost-wrap">${offer}</div></div>
<script src="${asset('turnstile.js')}" defer></script>
<script src="${asset('boost.js')}" defer></script>`;
  return layout({ title: 'Launchpad Boost for listed free AI tools | OpenOrbia', path: '/boost/', body, noindex: true, description: `A ${BOOST_DAYS}-day spotlight on the OpenOrbia homepage for a listed free AI tool, labeled Promoted.` });
}

export async function boostResponse({ request, env }) {
  if (!boostEnabled(env) || !env.DB) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const q = new URL(request.url).searchParams;
  const selected = eligibleTool(q.get('tool'))?.slug || '';
  const html = renderBoost({ spots: await freeSpotsLeft(env), siteKey: env.TURNSTILE_SITE_KEY || '', selected, paid: q.get('paid') === '1' });
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
