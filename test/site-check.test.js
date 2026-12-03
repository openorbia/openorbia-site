// /submit/ reads the maker's site for price: free, free and paid, paid, or unclear. A paid-looking tool is pointed to launch@openorbia.com.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pageWords, pricingSignal, pricingLink, githubPricing, lookup } from '../lib/lookup.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const verdict = text => pricingSignal(pageWords(`<body>${text}</body>`)).verdict;
const html = body => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });
const stub = map => {
  const calls = [];
  return { calls, fetchImpl: async url => { calls.push(url); const r = map[url]; return r ? r.clone() : new Response('no', { status: 404 }); } };
};

test('the price words on a page give free, free and paid, paid or unclear, with a short quote as evidence', () => {
  assert.equal(verdict('<h1>Free forever. No credit card.</h1>'), 'free');
  assert.equal(verdict('<p>Open-source and self-hosted. $0 for individuals.</p>'), 'free');
  assert.equal(verdict('<p>Free plan for individuals.</p><p>Pro $12/month per seat</p>'), 'free_and_paid');
  assert.equal(verdict('<p>Team $20 per user per month. Book a demo. Start your 14-day free trial.</p>'), 'paid');
  assert.equal(verdict('<p>A notes app with AI.</p>'), 'unclear');
  assert.equal(verdict('<p>Start a free trial</p>'), 'paid', 'a free trial is not a free plan');
  assert.equal(verdict('<script>var x = "free forever"</script><p>Contact sales</p>'), 'paid', 'scripts are not read');
  const s = pricingSignal(pageWords('<p>Free forever. Pro $9/month. Contact sales. Book a demo.</p>'));
  assert.ok(s.evidence.length <= 3 && s.evidence.every(e => e.length <= 60));
});

test('a licence on a GitHub repository is the answer; source-available and unknown licences stay unclear', () => {
  assert.equal(githubPricing('MIT').verdict, 'free');
  assert.deepEqual(githubPricing('Apache-2.0').evidence, ['Apache-2.0 licence']);
  for (const l of ['', 'BUSL-1.1', 'Elastic License 2.0', 'SSPL-1.0', 'NOASSERTION', 'Other']) assert.equal(githubPricing(l).verdict, 'unclear', l);
});

test('the pricing page is found only on the maker\'s own site, never another host', () => {
  const base = 'https://orbit.example.com/';
  assert.equal(pricingLink('<a href="/pricing">Pricing</a>', base), 'https://orbit.example.com/pricing');
  assert.equal(pricingLink('<a href="https://www.orbit.example.com/plans/?utm=1">See plans</a>', base), 'https://www.orbit.example.com/plans/');
  assert.equal(pricingLink('<a href="https://other.example.org/pricing">Pricing</a>', base), '', 'another host is never fetched');
  assert.equal(pricingLink('<a href="//evil.example/pricing">Pricing</a><a href="http://orbit.example.com/pricing">Pricing</a>', base), '');
  assert.equal(pricingLink('<script><a href="/pricing">Pricing</a></script><a href="/about">About</a>', base), '');
});

test('a website lookup reads the homepage and its pricing page, and answers paid, free or unclear; a missing pricing page just adds nothing', async () => {
  const home = '<html><head><title>Orbit</title></head><body><a href="/pricing">Pricing</a><p>Notes with AI.</p></body></html>';
  const paid = stub({ 'https://orbit.example.com/': html(home), 'https://orbit.example.com/pricing': html('<body>Team $20 per user per month. Contact sales.</body>') });
  const r = await lookup('https://orbit.example.com/', { fetchImpl: paid.fetchImpl });
  assert.equal(r.pricing.verdict, 'paid');
  assert.equal(r.pricing.page, 'https://orbit.example.com/pricing');
  assert.deepEqual(paid.calls.slice(0, 2), ['https://orbit.example.com/', 'https://orbit.example.com/pricing']);

  const free = stub({ 'https://orbit.example.com/': html(home), 'https://orbit.example.com/pricing': html('<body>Free forever. Pro $9/month.</body>') });
  assert.equal((await lookup('https://orbit.example.com/', { fetchImpl: free.fetchImpl })).pricing.verdict, 'free_and_paid');

  const none = stub({ 'https://orbit.example.com/': html(home) });
  const n = await lookup('https://orbit.example.com/', { fetchImpl: none.fetchImpl });
  assert.equal(n.pricing.verdict, 'unclear');
  assert.equal(n.pricing.page, '');

  const other = stub({ 'https://orbit.example.com/': html('<body><a href="https://elsewhere.example.org/pricing">Pricing</a></body>') });
  await lookup('https://orbit.example.com/', { fetchImpl: other.fetchImpl });
  assert.ok(!other.calls.some(u => u.includes('elsewhere')), 'a pricing link to another host is not followed');
});

test('a GitHub lookup answers from the licence and fetches no other page', async () => {
  const repo = { name: 'tool', full_name: 'a/tool', license: { spdx_id: 'MIT' }, stargazers_count: 5 };
  const s = stub({ 'https://api.github.com/repos/a/tool': new Response(JSON.stringify(repo), { headers: { 'content-type': 'application/json' } }) });
  const r = await lookup('https://github.com/a/tool', { fetchImpl: s.fetchImpl });
  assert.equal(r.pricing.verdict, 'free');
  assert.deepEqual(s.calls, ['https://api.github.com/repos/a/tool']);
});

test('the page shows the guess as a guess, sends a paid-looking tool to launch@openorbia.com, and still lets the maker fill in the form', () => {
  const page = file('lib/form-pages.js');
  for (const id of ['lc-price', 'paid-gate', 'paid-mail', 'paid-btn', 'paid-override']) assert.ok(page.includes(`id="${id}"`), id);
  assert.ok(page.includes('launch@openorbia.com') || page.includes("EMAIL = 'launch@openorbia.com'"));
  const js = file('public/assets/submit-lookup.js');
  assert.ok(js.includes("v === 'paid'") && js.includes('mailto:launch@openorbia.com?subject='));
  assert.ok(js.includes('We still check it against your docs'), 'never presented as checked');
  assert.ok(js.includes("override.addEventListener('click'"), 'the maker can override a wrong guess');
  assert.ok(!/innerHTML/.test(js), 'page text goes in as text, never as markup');
});
