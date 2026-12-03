// The draft docs-check (lib/docs-check.js, ops/scripts/docs-check.mjs): quotes and sources for each Free fact, flags where the maker and the pages disagree
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { draftCheck, renderDraft, installBlock, readmeText, quotes } from '../lib/docs-check.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = body => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });
const stub = map => {
  const calls = [];
  return { calls, fetchImpl: async url => { calls.push(url); const r = map[url]; if (r instanceof Response) return r.clone(); if (r && r.redirect) return new Response(null, { status: 302, headers: { location: r.redirect } }); return new Response('no', { status: 404 }); } };
};
const HOME = '<html><body><a href="/pricing">Pricing</a><a href="/docs">Docs</a><a href="/privacy">Privacy</a><p>Runs locally with Ollama. No credit card required.</p></body></html>';
const SITE = {
  'https://orbit.example.com/': html(HOME),
  'https://orbit.example.com/pricing': html('<body>Free forever for individuals. Pro $12/month per seat.</body>'),
  'https://orbit.example.com/docs': html('<body>Bring your own OpenAI API key to use cloud models.</body>'),
  'https://orbit.example.com/privacy': html('<body>We never store your prompts. Your files never leave your device.</body>'),
};
const json = o => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
const text = t => new Response(t, { headers: { 'content-type': 'text/plain' } });

test('a website is read on its own site only: homepage, pricing, docs, privacy; each fact gets a quote and its source page', async () => {
  const d = await draftCheck('https://orbit.example.com/', { fetchImpl: stub(SITE).fetchImpl });
  assert.deepEqual(d.pages.map(p => p.kind), ['homepage', 'pricing', 'docs', 'privacy']);
  const by = Object.fromEntries(d.facts.map(f => [f.fact, f]));
  assert.equal(by['Card needed for the free part'].value, 'no');
  assert.match(by['Card needed for the free part'].evidence[0].quote, /No credit card required/);
  assert.equal(by['Card needed for the free part'].evidence[0].url, 'https://orbit.example.com/');
  assert.match(by['Needs a paid service (or your own key)'].evidence[0].quote, /OpenAI API key/);
  assert.equal(by['Needs a paid service (or your own key)'].evidence[0].url, 'https://orbit.example.com/docs');
  assert.equal(by['Where data goes'].status, 'found');
  assert.equal(by['Where data goes'].evidence[0].url, 'https://orbit.example.com/privacy');
  assert.ok(by['Free: what is free'].value.startsWith('a free part and paid plans'));
  assert.ok(d.facts.every(f => (f.status === 'UNCONFIRMED') === !f.evidence.length), 'found always has a quote, UNCONFIRMED never does');
});

test('a link that redirects to another site is not read, and the draft says so', async () => {
  const s = stub({ 'https://orbit.example.com/': html(HOME), 'https://orbit.example.com/pricing': { redirect: 'https://other.example.org/pricing' }, 'https://other.example.org/pricing': html('<body>Free forever</body>') });
  const d = await draftCheck('https://orbit.example.com/', { fetchImpl: s.fetchImpl });
  assert.ok(!d.pages.some(p => p.url.includes('other.example.org')));
  assert.ok(d.flags.some(f => f.includes('redirected to another site') && f.includes('other.example.org')));
});

test('what the maker said is set against the pages: a card, a paid service, a free plan that looks paid', async () => {
  const d = await draftCheck('https://orbit.example.com/', { fetchImpl: stub(SITE).fetchImpl, maker: { card_required: 'yes', paid_level: 'none' } });
  assert.ok(d.flags.some(f => /Maker says a card is needed, but a page says: .*No credit card/.test(f)));
  assert.ok(d.flags.some(f => /Maker says no paid service is needed, but a page says: .*OpenAI API key/.test(f)));
  const paid = stub({ 'https://p.example.com/': html('<body><a href="/pricing">Pricing</a></body>'), 'https://p.example.com/pricing': html('<body>Team $20 per user per month. Book a demo.</body>') });
  const p = await draftCheck('https://p.example.com/', { fetchImpl: paid.fetchImpl, maker: { free_kind: 'free_plan' } });
  assert.ok(p.flags.some(f => f.includes('free plan, but the pages look paid')));
});

test('a GitHub repository: licence from the API, README prose only, the install block verbatim with its heading cited, no project code fetched', async () => {
  const readme = '# Tool\n\n- [Integration](https://x.example/) sends your data to a cloud\n\nThe app runs locally and works offline.\n\n## Download\n\n### macOS\n\n```shell\ncurl -fsSL https://tool.example/install.sh | sh\n```\n\n## Other\n';
  const s = stub({
    'https://api.github.com/repos/a/tool': json({ license: { spdx_id: 'MIT' }, archived: false, pushed_at: '2026-11-20T00:00:00Z', homepage: '' }),
    'https://api.github.com/repos/a/tool/readme': text(readme),
  });
  const d = await draftCheck('https://github.com/a/tool', { fetchImpl: s.fetchImpl, maker: { license: 'Apache-2.0' } });
  const setup = d.facts.find(f => f.fact.startsWith('Setup'));
  assert.equal(setup.value, 'curl -fsSL https://tool.example/install.sh | sh');
  assert.match(setup.evidence[0].quote, /section "Download"/);
  assert.ok(d.facts.find(f => f.fact.startsWith('Free')).value.startsWith('free'));
  assert.equal(d.facts.find(f => f.fact === 'Where data goes').status, 'UNCONFIRMED', 'link lists in a README are not the tool talking about itself');
  assert.ok(d.flags.includes('Maker says licence Apache-2.0, GitHub says MIT'));
  assert.ok(s.calls.every(u => u.startsWith('https://api.github.com/')));
});

test('the draft never overstates: it says DRAFT and unchecked, keeps UNCONFIRMED visible, and keeps a pipe in a command', async () => {
  const s = stub({ 'https://api.github.com/repos/a/tool': json({}), 'https://api.github.com/repos/a/tool/readme': text('## Install\n\n```\nnpm i | tee x\n```\n') });
  const md = renderDraft(await draftCheck('https://github.com/a/tool', { fetchImpl: s.fetchImpl }));
  assert.match(md, /\*\*DRAFT, \d{4}-\d{2}-\d{2}\.\*\* Read by keyword/);
  assert.ok(md.includes('Nothing here is checked or approved') && md.includes('UNCONFIRMED'));
  assert.ok(md.includes('npm i &#124; tee x'));
});

test('helpers: install sections, README prose and quotes', () => {
  assert.equal(installBlock('# A\ntext'), null);
  assert.equal(installBlock('## Usage\n```\nrun it\n```').commands, 'run it');
  assert.ok(!readmeText('- [A](http://a) lists\n```\ncode\n```\nplain').includes('code'));
  assert.equal(readmeText('plain **text** [link](http://x)'), 'plain text link');
  assert.deepEqual(quotes('nothing here', [/credit card/]), []);
});

test('a link that cannot be read is refused or reported, never guessed', async () => {
  await assert.rejects(draftCheck('http://orbit.example.com/', { fetchImpl: stub({}).fetchImpl }), /https/);
  await assert.rejects(draftCheck('https://localhost/', { fetchImpl: stub({}).fetchImpl }));
  await assert.rejects(draftCheck('https://orbit.example.com/', { fetchImpl: stub({}).fetchImpl }), /could be read/);
});

test('the CLI only reads and prints (a file only when --out is given), and the researcher role and ops README say how to use the draft', () => {
  const cli = file('ops/scripts/docs-check.mjs');
  assert.ok(cli.includes('draftCheck(link'));
  assert.equal((cli.match(/writeFileSync\(/g) || []).length, 1);
  assert.ok(cli.includes("writeFileSync(opt('--out'), md)"));
  assert.ok(file('ops/roles/researcher.md').includes('ops/scripts/docs-check.mjs'));
  assert.ok(file('ops/README.md').includes('docs-check.mjs'));
});
