// /tools/utm-builder/: a free campaign-link (UTM) builder for makers. It runs entirely in the browser (public/assets/utm-builder.js):
// nothing is sent to OpenOrbia or anyone else, and the server never fetches a URL. The parameter names, which ones to always set, and
// the case-sensitivity note come from Google Analytics Help, "URL builders: Collect campaign data with custom URLs" (GA_DOC).

import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';

const SITE = 'https://www.openorbia.com';
export const PATH = '/tools/utm-builder/';
export const GA_DOC = 'https://support.google.com/analytics/answer/10917952';
export const CHECKED_LABEL = 'Nov 28, 2026';

// name, label, required, hint with GA_DOC's example values (no placeholders: they read like filled-in values)
export const FIELDS = [
  { name: 'utm_source', label: 'Source', required: true, hint: 'Who sends the visit: google, newsletter4, billboard.' },
  { name: 'utm_medium', label: 'Medium', required: true, hint: 'How it gets there: cpc, banner, email.' },
  { name: 'utm_campaign', label: 'Campaign', required: true, hint: 'The product, slogan or promo code: spring_sale.' },
  { name: 'utm_id', label: 'Campaign ID', required: false, hint: 'Optional. The same ID you use when you upload campaign data.' },
  { name: 'utm_term', label: 'Term', required: false, hint: 'Optional. The paid keyword.' },
  { name: 'utm_content', label: 'Content', required: false, hint: 'Optional. Tells two links apart, like two buttons in one email: toplink.' },
];

const field = f => `<div class="ff"><label for="${f.name}">${esc(f.label)} <code>${f.name}</code>${f.required ? '<span class="ff-req" aria-hidden="true"> *</span>' : ''}</label>
    <input type="text" id="${f.name}" name="${f.name}"${f.required ? ' required' : ''} autocomplete="off" spellcheck="false" maxlength="200" aria-describedby="${f.name}-hint">
    <p class="ff-hint" id="${f.name}-hint">${esc(f.hint)}</p></div>`;

export function utmBuilderJsonLd() {
  const url = SITE + PATH;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'For makers', item: `${SITE}/makers/` },
        { '@type': 'ListItem', position: 2, name: 'UTM link builder', item: url },
      ] },
      { '@type': 'WebApplication', name: 'UTM link builder', url, applicationCategory: 'BusinessApplication', operatingSystem: 'Any (runs in the browser)',
        isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    ],
  };
}

export function renderUtmBuilder() {
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/makers/">For makers</a><span aria-hidden="true">/</span><span>UTM link builder</span></nav>
<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Free tool for makers</span>
  <h1>UTM link <em>builder</em></h1>
  <p>Add campaign tags to a link, so your analytics shows which post, email or launch sent each visitor. It runs in your browser: nothing you type is sent to OpenOrbia or anyone else.</p>
</section>
<section class="utm" aria-labelledby="utm-h">
  <h2 id="utm-h" class="sr">Build your link</h2>
  <form class="form utm-form" id="utm-form" novalidate>
    <p class="ff-req-note">Fields marked <span aria-hidden="true">*</span> are required.</p>
    <div class="ff"><label for="utm-url">Your page <span class="ff-req" aria-hidden="true"> *</span></label>
    <input type="url" id="utm-url" name="url" required autocomplete="url" spellcheck="false" maxlength="2000" aria-describedby="utm-url-hint">
    <p class="ff-hint" id="utm-url-hint">Starts with https:// or http://. Anything already after ? or # is kept.</p></div>
    ${FIELDS.map(field).join('\n    ')}
  </form>
  <div class="utm-out" aria-labelledby="utm-out-h">
    <h2 id="utm-out-h">Your link</h2>
    <p class="utm-result" id="utm-result" role="status" aria-live="polite">Fill in your page, source, medium and campaign.</p>
    <p class="utm-actions"><button class="btn pri" type="button" id="utm-copy" data-copy="" data-copied="Copied" disabled>Copy link</button></p>
    <noscript><p class="form-msg err">This builder needs JavaScript. It runs in your browser and sends nothing.</p></noscript>
  </div>
</section>
<section class="about cat-more" aria-labelledby="utm-tips-h">
  <h2 id="utm-tips-h">Good to know</h2>
  <ul>
    <li>Google Analytics says to always set source, medium and campaign.</li>
    <li>Values are case sensitive: <code>utm_source=google</code> and <code>utm_source=Google</code> are counted as two different sources. Pick one spelling and keep it.</li>
    <li>Spaces become <code>+</code> in the link, and analytics tools read them back as spaces.</li>
    <li>Launching on OpenOrbia? Your launch page already counts visits. Tag the links you post elsewhere: for example source <code>x</code>, medium <code>social</code>, campaign <code>openorbia_launch</code>.</li>
  </ul>
  <p class="tool-note">Parameter names and advice from Google Analytics Help, <a href="${GA_DOC}" target="_blank" rel="noopener">“URL builders: Collect campaign data with custom URLs” ↗</a>, checked ${esc(CHECKED_LABEL)}. <a href="/makers/">More for makers</a></p>
</section>
<script src="${asset('utm-builder.js')}" defer></script>`;
  return layout({
    title: 'Free UTM link builder: tag your campaign links | OpenOrbia',
    description: 'Free UTM link builder that runs in your browser. Add utm_source, utm_medium and utm_campaign to any link. Nothing is sent anywhere.',
    path: PATH,
    body,
    jsonLd: utmBuilderJsonLd(),
  });
}

export const utmBuilderResponse = () => new Response(renderUtmBuilder(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
