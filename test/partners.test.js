// Transparency Partners (lib/partners.js): makers take part without influencing verification
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPartners, INDEPENDENCE, PARTNERS_PATH } from '../lib/partners.js';
import { sitemapXml } from '../lib/seo.js';

test('the page lists what makers can do and every independence rule', () => {
  const html = renderPartners();
  for (const s of ['Claim your listing.', 'Confirm or correct your pricing.', 'Send updated docs.', 'Show what we verified.', 'Take part in the research.']) assert.ok(html.includes(s), s);
  for (const r of INDEPENDENCE) assert.ok(html.includes(r.replace(/'/g, '&#39;')), r);
  assert.ok(INDEPENDENCE.some(r => /never changes a check result/.test(r)));
  assert.ok(INDEPENDENCE.some(r => /no partner list, partner label or partner ranking/.test(r)));
  assert.ok(!/\$\d|price per|subscription fee/i.test(html), 'free: no fee anywhere');
});

test('linked from the claim page and in the sitemap', async () => {
  const { renderClaim } = await import('../lib/claim.js');
  const { TOOLS } = await import('../public/assets/tools.js');
  assert.ok(renderClaim(TOOLS[0]).includes('href="/partners/"'));
  assert.ok(sitemapXml().includes(`<loc>https://www.openorbia.com${PARTNERS_PATH}</loc>`));
});
