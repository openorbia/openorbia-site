// The review sheet for new /submit/ rows (lib/submissions-review.js, ops/scripts/submissions-review.mjs) and the sharper docs-check facts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NEW_SQL, COLUMNS, parseRows, reviewRow, verdictOf, renderSheet } from '../lib/submissions-review.js';
import { draftCheck, quotes } from '../lib/docs-check.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = body => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });
const stub = map => ({ fetchImpl: async url => { const r = map[url]; return r instanceof Response ? r.clone() : new Response('no', { status: 404 }); } });

test('the database read is one plain SELECT of new rows, at most 5, without the maker\'s name or email', () => {
  assert.ok(NEW_SQL().startsWith('SELECT ') && NEW_SQL().includes("WHERE status = 'new'") && NEW_SQL().endsWith('LIMIT 5'));
  assert.ok(NEW_SQL(99).endsWith('LIMIT 5') && NEW_SQL(2).endsWith('LIMIT 2') && NEW_SQL('x; DROP TABLE submissions').endsWith('LIMIT 5'));
  assert.ok(!/email|maker_name/.test(COLUMNS));
  assert.ok(!/UPDATE|INSERT|DELETE|DROP/i.test(NEW_SQL()));
  const cli = file('ops/scripts/submissions-review.mjs');
  assert.ok(!/UPDATE |INSERT |DELETE |DROP /.test(cli), 'it never changes a row');
  assert.equal((cli.match(/writeFileSync\(/g) || []).length, 1);
});

test('wrangler JSON output and a bare saved array both parse; rows without a link are dropped', () => {
  const row = { id: 3, tool_name: 'Orbit', url: ' https://orbit.example.com/ ', license: 'MIT', free_kind: 'open_source', card_required: 'no', paid_level: 'none', email: 'secret@example.com' };
  for (const text of [JSON.stringify([{ results: [row, { id: 4 }], success: true }]), JSON.stringify([row, { id: 4 }])]) {
    const rows = parseRows(text);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].url, 'https://orbit.example.com/');
    assert.ok(!('email' in rows[0]), 'an email is never carried along');
  }
  assert.throws(() => parseRows('not json'), /not JSON/);
});

test('the sheet puts what needs a decision first: listed, unreadable, flagged, thin, ready; and says it is a draft', async () => {
  const site = { 'https://ok.example.com/': html('<body>Free forever. No credit card required.</body>'), 'https://flag.example.com/': html('<body>Credit card required. Free forever.</body>') };
  const s = stub(site);
  const check = (url, o) => draftCheck(url, { ...o, fetchImpl: s.fetchImpl });
  const rows = [
    { id: 1, tool_name: 'Ready', url: 'https://ok.example.com/', card_required: 'no' },
    { id: 2, tool_name: 'Flagged', url: 'https://flag.example.com/', card_required: 'no' },
    { id: 3, tool_name: 'Gone', url: 'https://gone.example.com/' },
    { id: 4, tool_name: 'Dupe', url: 'https://ok.example.com/' },
  ];
  const items = [];
  for (const r of rows) items.push(await reviewRow(r, { check, listedIn: row => (row.id === 4 ? ['Launch List: Dupe'] : []) }));
  assert.equal(verdictOf(items[3]).rank, 0);
  assert.equal(verdictOf(items[2]).rank, 1);
  assert.equal(verdictOf(items[1]).rank, 2);
  assert.ok(items[2].error);
  const md = renderSheet(items, '2026-12-03');
  const order = ['#4 Dupe', '#3 Gone', '#2 Flagged', '#1 Ready'].map(t => md.indexOf(`**${t}**`));
  assert.ok(order.every(i => i > 0) && order.every((i, k) => !k || i > order[k - 1]), 'most urgent first');
  assert.match(md, /\*\*DRAFT\.\*\* 4 new submissions/);
  assert.ok(md.includes('Nothing here is checked or approved, no row was changed and nothing was sent'));
  assert.ok(md.includes('Maker says no card is needed'));
  assert.equal(renderSheet([], '2026-12-03').includes('Nothing new to review.'), true);
});

test('quotes are whole sentences when they are short', () => {
  const text = 'Welcome to the tool. We do not collect, store or sell your prompts. Pricing is simple.';
  assert.deepEqual(quotes(text, [/never|do not collect/i]), ['We do not collect, store or sell your prompts.']);
});

test('where data goes, paid-service and free-limit facts come from the privacy, docs and pricing pages with the sentence as the quote', async () => {
  const s = stub({
    'https://orbit.example.com/': html('<body><a href="/pricing">Pricing</a><a href="/privacy">Privacy</a><a href="/docs">Docs</a><p>Notes with AI.</p></body>'),
    'https://orbit.example.com/pricing': html('<body>The free plan includes 100 requests per day. Pro is $10/month per seat. Liability is not limited to fees.</body>'),
    'https://orbit.example.com/privacy': html('<body>We never store your prompts. Everything is processed on-device.</body>'),
    'https://orbit.example.com/docs': html('<body>Cloud models need a paid plan.</body>'),
  });
  const d = await draftCheck('https://orbit.example.com/', { fetchImpl: s.fetchImpl });
  const by = Object.fromEntries(d.facts.map(f => [f.fact, f]));
  assert.equal(by['Where data goes'].value, 'the page says it stays on your device');
  assert.equal(by['Where data goes'].evidence[0].quote, 'We never store your prompts.');
  assert.match(by['Free: limits'].evidence[0].quote, /100 requests per day/);
  assert.ok(!by['Free: limits'].evidence.some(e => /not limited to fees/.test(e.quote)), '"not limited to" in legal text is not a limit');
  assert.match(by['Needs a paid service (or your own key)'].evidence[0].quote, /paid plan/);
});

test('a page the homepage does not link is tried once at its usual address on the same site', async () => {
  const calls = [];
  const fetchImpl = async url => { calls.push(url); return url === 'https://orbit.example.com/' ? html('<body>Hello</body>') : new Response('no', { status: 404 }); };
  await draftCheck('https://orbit.example.com/', { fetchImpl });
  assert.ok(calls.includes('https://orbit.example.com/pricing') && calls.includes('https://orbit.example.com/privacy'));
  assert.ok(calls.every(u => u.startsWith('https://orbit.example.com/')));
});

test('the ops README and the researcher role say how to get the sheet', () => {
  assert.ok(file('ops/README.md').includes('submissions-review.mjs') && file('ops/roles/researcher.md').includes('submissions-review.mjs'));
});
