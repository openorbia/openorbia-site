// /terms/ (lib/terms.js): the terms and refund policy, added 2026-12-01 because the site sells a paid service through Stripe
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderTerms, termsResponse, SELLER_LINE, TERMS_PATH, REFUNDS_PATH } from '../lib/terms.js';
import { renderDirectories, faqItems, DELIVERY_DAYS, GUARANTEE_LISTINGS, GUARANTEE_DAYS, PLANS } from '../lib/directories.js';
import { footerHtml } from '../lib/footer.js';
import { STATIC_PATHS } from '../lib/seo.js';
import { SLASH_PAGES } from '../lib/security-headers.js';

const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

test('/terms/ answers 200 with the seller, a refunds section, and the paid-service promises read from lib/directories.js', async () => {
  const res = termsResponse();
  assert.equal(res.status, 200);
  const html = await res.text(), t = text(html);
  assert.ok(t.includes(SELLER_LINE) && SELLER_LINE.includes('Khaja Syed') && SELLER_LINE.includes('sole proprietor'));
  assert.ok(html.includes('id="refunds"') && REFUNDS_PATH === `${TERMS_PATH}#refunds`);
  assert.ok(t.includes(`within ${DELIVERY_DAYS.launch} days for Launch and ${DELIVERY_DAYS.max} days for Max`));
  assert.ok(t.includes(`at least ${GUARANTEE_LISTINGS} live listings within ${GUARANTEE_DAYS} days`));
  for (const p of PLANS) assert.ok(t.includes(p.name), p.name);
  assert.ok(t.includes('Paying never changes anything on OpenOrbia'));
  assert.ok(!/governing law|courts? of/i.test(t), 'no governing-law clause: the founder left it out for now');
});

test('the refund policy says what the /directories/ FAQ says', () => {
  const faq = faqItems().find(([q]) => q === 'Can I get a refund?')[1];
  assert.ok(faq.startsWith('A full refund if you ask before we start.') && faq.includes('resubmit anything that gets stuck'));
  const t = text(renderTerms());
  assert.ok(t.includes('Before we start work on your order: a full refund') && t.includes('we resubmit anything that gets stuck instead of refunding'));
});

test('the seller and the terms sit right under the payment buttons on /directories/, and the footer links Terms and Refunds', () => {
  const d = renderDirectories();
  const plans = d.indexOf('<div class="dir-plans">'), seller = d.indexOf('class="tool-note dir-seller"');
  assert.ok(plans > 0 && seller > plans && seller < d.indexOf('</section>', plans));
  assert.ok(d.includes(`<a href="${TERMS_PATH}">Terms</a> · <a href="${REFUNDS_PATH}">Refund policy</a>`));
  assert.ok(footerHtml(2026).includes('<a href="/terms/">Terms</a><a href="/terms/#refunds">Refunds</a>'));
  assert.ok(STATIC_PATHS.includes('/terms/') && SLASH_PAGES.test('/terms'), 'in the sitemap, and /terms redirects to /terms/');
});
