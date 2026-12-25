// Maker claims (lib/claim.js): a maker links to their tool's OpenOrbia page from the tool's own site or README, we check only the
// addresses already on the listing, and the tool page shows "Verified maker".

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linksToTool, claimTargets, findBadge, handleClaim, isVerified, renderClaim, claimBadges, checkClaim } from '../lib/claim.js';
import { renderTool, toolResponse } from '../lib/tool-pages.js';
import { handleAdmin } from '../lib/admin-api.js';
import { SITEVERIFY_URL } from '../lib/turnstile.js';
import { toolBySlug } from '../public/assets/tools.js';
import { createDb } from './helpers/d1.js';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const site = toolBySlug('anythingllm');   // has a website and a repo
const repoOnly = toolBySlug('n8n');       // repo only

// pages keyed by URL; Turnstile accepts "good"; anything else is a 404
const stub = pages => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push(String(url));
    if (String(url) === SITEVERIFY_URL) return new Response(JSON.stringify({ success: new URLSearchParams(init.body).get('response') === 'good' }));
    return pages[String(url)] !== undefined ? new Response(pages[String(url)], { status: 200 }) : new Response('nope', { status: 404 });
  };
  return { fetchImpl, calls };
};
const post = body => new Request('https://www.openorbia.com/api/claim', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: 'https://www.openorbia.com', 'cf-connecting-ip': '1.2.3.4', 'user-agent': 'UA' } });
const env = db => ({ DB: db, VOTE_SECRET: 'test-secret', TURNSTILE_SECRET_KEY: 'ts' });

test('a link counts only when it points at this tool\'s own page', () => {
  assert.ok(linksToTool('<a href="https://www.openorbia.com/tool/n8n/">', 'n8n'));
  assert.ok(linksToTool('[x](https://openorbia.com/tool/n8n)', 'n8n'));
  assert.ok(!linksToTool('https://www.openorbia.com/tool/n8n-pro/', 'n8n'), 'another tool\'s page is not this one');
  assert.ok(!linksToTool('https://www.openorbia.com/', 'n8n'), 'the homepage alone is not a claim');
  assert.ok(!linksToTool('https://evil.example/openorbia.com/tool/n8n/', 'n8n'));
});

test('we look only at the listing\'s own website and README, never an address the visitor sends', () => {
  assert.deepEqual(claimTargets(site).map(t => t.url).slice(0, 2), ['https://anythingllm.com', 'https://raw.githubusercontent.com/Mintplex-Labs/anything-llm/HEAD/README.md']);
  assert.ok(claimTargets(repoOnly).every(t => t.url.includes('n8n-io/n8n')));
  const c = checkClaim({ slug: 'n8n', email: 'Me@Example.com', note: 'hi', url: 'https://attacker.example' });
  assert.deepEqual(Object.keys(c.value), ['tool', 'email', 'note']);
  assert.equal(c.value.email, 'me@example.com');
  assert.equal(checkClaim({ slug: 'nope', email: 'a@b.co' }).error, 'slug');
});

test('findBadge: found in the README, or not found with where we looked', async () => {
  const ok = await findBadge(repoOnly, stub({ 'https://raw.githubusercontent.com/n8n-io/n8n/HEAD/README.md': 'Badge: [![Listed](x)](https://www.openorbia.com/tool/n8n/)' }).fetchImpl);
  assert.deepEqual(ok, { found: true, where: 'https://github.com/n8n-io/n8n#readme' });
  const no = await findBadge(site, stub({ 'https://anythingllm.com': '<html>nothing</html>' }).fetchImpl);
  assert.equal(no.found, false);
  assert.equal(no.looked[0], 'https://anythingllm.com');
});

test('a verified claim is saved, the tool page shows Verified maker, and the admin can revoke it', async () => {
  const db = createDb();
  const { fetchImpl } = stub({ 'https://anythingllm.com': '<a href="https://www.openorbia.com/tool/anythingllm/"><img></a>' });
  const miss = await handleClaim({ request: post({ slug: 'n8n', email: 'a@b.co', turnstile: 'good' }), env: env(db), now: NOW, fetchImpl });
  assert.equal(miss.status, 422);
  assert.equal((await miss.json()).code, 'badge_not_found');
  assert.equal(await isVerified(db, 'n8n'), false);

  const res = await handleClaim({ request: post({ slug: 'anythingllm', email: 'Maker@Example.com', note: 'New free tier', turnstile: 'good' }), env: env(db), now: NOW, fetchImpl });
  const out = await res.json();
  assert.equal(res.status, 200, JSON.stringify(out));
  assert.equal(out.verified, true);
  assert.equal(out.where, 'https://anythingllm.com');
  assert.deepEqual({ ...db.rows('SELECT slug, email, note, source_url, status FROM claims')[0] }, { slug: 'anythingllm', email: 'maker@example.com', note: 'New free tier', source_url: 'https://anythingllm.com', status: 'verified' });
  assert.equal(await isVerified(db, 'anythingllm'), true);

  const page = await (await toolResponse({ params: { slug: 'anythingllm' }, env: { DB: db } })).text();
  assert.ok(page.includes('Verified maker</a>') && page.includes('Maker: send us a change'));
  assert.ok(!page.includes('maker@example.com'), 'the email is never shown');

  const call = (path, body) => handleAdmin({ request: new Request(`http://localhost:8788/api/admin/${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:8788' }, body: JSON.stringify(body) } : {}), env: { DB: db, ADMIN_EMAILS: 'admin@example.com', ADMIN_DEV_EMAIL: 'admin@example.com', VOTE_SECRET: 'test-secret-0123456789abcdef' }, now: NOW });
  const list = await (await call('claims')).json();
  assert.equal(list.claims[0].note, 'New free tier');
  assert.equal((await call('claims/update', { id: list.claims[0].id, status: 'revoked' })).status, 200);
  assert.equal(await isVerified(db, 'anythingllm'), false);
  assert.equal(db.rows("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'claim.update'")[0].n, 1);
});

test('turnstile, origin and a missing table are handled; unclaimed pages invite the maker', async () => {
  const db = createDb();
  const { fetchImpl } = stub({});
  assert.equal((await handleClaim({ request: post({ slug: 'n8n', email: 'a@b.co', turnstile: 'bad' }), env: env(db), now: NOW, fetchImpl })).status, 400);
  const foreign = new Request('https://www.openorbia.com/api/claim', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', origin: 'https://evil.example' } });
  assert.equal((await handleClaim({ request: foreign, env: env(db), now: NOW, fetchImpl })).status, 403);
  db.sql('DROP TABLE claims');
  assert.equal(await isVerified(db, 'n8n'), false);
  assert.ok(renderTool(repoOnly).includes('<a href="/tool/n8n/claim/">Claim this listing</a>'));
});

test('the claim page: badges link to the tool page, noindex, forms.js and no inline script', () => {
  const html = renderClaim(site, { siteKey: 'k', now: NOW });
  assert.ok(html.includes('<meta name="robots" content="noindex">'));
  assert.ok(html.includes('data-kind="claim" action="/api/claim"'));
  assert.ok(html.includes('<input type="hidden" name="slug" value="anythingllm">'));
  for (const b of claimBadges(site, NOW)) assert.ok(b.html.includes('href="https://www.openorbia.com/tool/anythingllm/"') && b.markdown.endsWith('(https://www.openorbia.com/tool/anythingllm/)'));
  const lower = html.toLowerCase();
  assert.equal(lower.split('<script').length, lower.split('<script src=').length, 'every script is a file in public/assets');
});
