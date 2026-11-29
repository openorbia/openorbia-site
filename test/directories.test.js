// /directories/ (lib/directories.js): the paid directory submission service, kept honest
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { DIRECTORIES, PLANS, PAYMENT_LINKS, isPaymentLink, planOnSale, anyOnSale, DIRECTORY_PATHS, directoriesResponse, renderDirectories } from '../lib/directories.js';
import { sitemapXml } from '../lib/seo.js';
import { canonicalRedirect } from '../lib/security-headers.js';

test('every directory is sourced on its own https page, free to submit, and listed once', () => {
  const names = new Set();
  for (const d of DIRECTORIES) {
    assert.ok(!names.has(d.name.toLowerCase()), `${d.name}: once`); names.add(d.name.toLowerCase());
    for (const k of ['url', 'submit', 'source']) assert.match(d[k], /^https:\/\//, `${d.name}: ${k}`);
    assert.ok(['launch', 'ai', 'startup', 'software', 'opensource', 'dev'].includes(d.category), `${d.name}: category`);
    assert.ok(['yes', 'wait'].includes(d.free), `${d.name}: only directories with a free way to submit`);
    assert.ok(['none', 'email', 'account'].includes(d.account), `${d.name}: account`);
    assert.match(d.checked, /^\d{4}-\d{2}-\d{2}$/, `${d.name}: checked`);
  }
});

test('a plan is on sale only with enough checked directories and a real Stripe Payment Link', () => {
  assert.deepEqual(PLANS.map(p => [p.id, p.price, p.size]), [['starter', 29, 50], ['pro', 59, 100], ['max', 99, 200]]);
  for (const p of PLANS) {
    const link = PAYMENT_LINKS[p.id];
    assert.ok(link === '' || isPaymentLink(link), `${p.id}: an empty link or a buy.stripe.com link`);
    assert.equal(planOnSale(p), DIRECTORIES.length >= p.size && isPaymentLink(link), p.id);
  }
  assert.ok(!isPaymentLink('https://evil.example/buy.stripe.com/x') && !isPaymentLink('http://buy.stripe.com/x'));
});

test('the page: the rules, the public list, "Opening soon" until a plan is on sale, and noindex until then', async () => {
  const res = directoriesResponse();
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<link rel="canonical" href="https://openorbia.com/directories/">'));
  assert.ok(html.includes('Paying never changes anything on OpenOrbia.'));
  assert.ok(html.includes('Launching on OpenOrbia is free'));
  assert.ok(html.includes("we can't promise any site will list you"));
  for (const d of DIRECTORIES) assert.ok(html.includes(`href="${d.url}"`), d.name);
  for (const p of PLANS) assert.ok(html.includes(`$${p.price}`), p.id);
  if (!anyOnSale()) {
    assert.ok(html.includes('Opening soon') && !html.includes('buy.stripe.com'));
    assert.ok(html.includes('<meta name="robots" content="noindex">'));
    assert.deepEqual(DIRECTORY_PATHS, []);
    assert.ok(!sitemapXml().includes('/directories/'));
  }
  assert.ok(renderDirectories() === html);
});

test('routing: function and middleware, slash redirect', () => {
  assert.ok(existsSync(new URL('../functions/directories/index.js', import.meta.url)) && existsSync(new URL('../functions/directories/_middleware.js', import.meta.url)));
  assert.equal(canonicalRedirect(new Request('https://openorbia.com/directories')).headers.get('location'), '/directories/');
});
