// "Did this work for you?" on tool pages: the card (lib/feedback.js, lib/tool-pages.js), POST and GET /api/feedback, the migration,
// and the browser script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { feedbackCard, handleFeedbackPost, handleFeedbackGet, cleanNote, NOTE_MAX, MIN_SHOWN, FEEDBACK_LIMIT } from '../lib/feedback.js';
import { renderTool } from '../lib/tool-pages.js';
import { toolBySlug } from '../public/assets/tools.js';
import { MIGRATIONS } from '../lib/migrations.js';
import { onRequestPost, onRequestGet, onRequest } from '../functions/api/feedback.js';
import { createDb } from './helpers/d1.js';

const ORIGIN = 'https://www.openorbia.com';
const NOW = Date.parse('2026-12-20T12:00:00Z');
const SLUG = 'ollama';
const tool = toolBySlug(SLUG);

const post = (body, { origin = ORIGIN, ip = '1.1.1.1', type = 'application/json', raw } = {}) => new Request(`${ORIGIN}/api/feedback`, {
  method: 'POST', body: raw ?? JSON.stringify(body),
  headers: { 'content-type': type, ...(origin ? { origin } : {}), 'cf-connecting-ip': ip, 'user-agent': `UA-${ip}` },
});
const get = slug => new Request(`${ORIGIN}/api/feedback?slug=${encodeURIComponent(slug)}`);
const setup = () => { const db = createDb(); return { db, env: { DB: db, VOTE_SECRET: 'test-secret' } }; };
const send = (env, body, opts, now = NOW) => handleFeedbackPost({ request: post({ slug: SLUG, ...body }, opts), env, now });

test('every tool page has the card, hidden until its script runs, with both answers and a note form', () => {
  assert.ok(tool, 'the test tool is listed');
  const html = renderTool(tool);
  assert.equal((html.match(/data-feedback="/g) || []).length, 1, 'once per page');
  const card = feedbackCard(tool);
  assert.ok(html.includes(card));
  assert.match(card, /<section class="didwork" data-feedback="ollama"[^>]* hidden>/);
  assert.ok(card.includes('Did this work for you?'));
  assert.ok(card.includes('data-outcome="worked"') && card.includes('Got it working'));
  assert.ok(card.includes('data-outcome="stuck"') && card.includes('Got stuck'));
  assert.ok(card.includes(`maxlength="${NOTE_MAX}"`));
  assert.ok(card.includes('name="company" tabindex="-1"'), 'the hidden field bots fill');
  assert.match(card, /<script src="\/assets\/did-this-work\.js\?v=[0-9a-f]{10}" defer><\/script>/, 'an external script, no inline code');
  // a tool without setup steps gets the card too, before the Stuck? card
  const noSteps = { ...tool, facts: { ...tool.facts, firstResult: undefined } };
  const html2 = renderTool(noSteps);
  assert.ok(html2.indexOf('data-feedback=') > 0 && html2.indexOf('data-feedback=') < html2.indexOf('class="stuck"'));
});

test('an answer is saved once per visitor per tool; answering again changes it, other visitors add to the count', async () => {
  const { db, env } = setup();
  let res = await send(env, { outcome: 'worked' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, worked: 1, stuck: 0 });
  res = await send(env, { outcome: 'stuck' });
  assert.deepEqual(await res.json(), { ok: true, worked: 0, stuck: 1 });
  res = await send(env, { outcome: 'worked' }, { ip: '2.2.2.2' });
  assert.deepEqual(await res.json(), { ok: true, worked: 1, stuck: 1 });
  const rows = db.rows('SELECT * FROM tool_feedback');
  assert.equal(rows.length, 2);
  for (const r of rows) {
    assert.match(r.visitor_hash, /^[0-9a-f]{64}$/);
    assert.ok(!JSON.stringify(r).includes('1.1.1.1') && !JSON.stringify(r).includes('UA-'), 'no IP or user agent stored');
    assert.equal(r.status, 'new');
  }
});

test('a note waits for approval; changing the note sends it back for review, changing only the answer keeps it', async () => {
  const { db, env } = setup();
  await send(env, { outcome: 'worked', note: '  Needed   8 GB\nof RAM ' });
  let [r] = db.rows('SELECT * FROM tool_feedback');
  assert.equal(r.note, 'Needed 8 GB of RAM');
  db.sql("UPDATE tool_feedback SET status = 'approved'");
  await send(env, { outcome: 'stuck' });
  [r] = db.rows('SELECT * FROM tool_feedback');
  assert.equal(r.status, 'approved'); assert.equal(r.note, 'Needed 8 GB of RAM'); assert.equal(r.outcome, 'stuck');
  await send(env, { outcome: 'stuck', note: 'Something else' });
  [r] = db.rows('SELECT * FROM tool_feedback');
  assert.equal(r.status, 'new'); assert.equal(r.note, 'Something else');
});

test('GET shows counts and only approved notes, newest first', async () => {
  const { db, env } = setup();
  await send(env, { outcome: 'worked', note: 'Approved one' }, { ip: '1.1.1.1' }, NOW);
  await send(env, { outcome: 'stuck', note: 'Waiting one' }, { ip: '2.2.2.2' }, NOW + 1000);
  await send(env, { outcome: 'worked', note: 'Hidden one' }, { ip: '3.3.3.3' }, NOW + 2000);
  await send(env, { outcome: 'worked', note: 'Approved two' }, { ip: '4.4.4.4' }, NOW + 3000);
  db.sql("UPDATE tool_feedback SET status = 'approved' WHERE note LIKE 'Approved%'");
  db.sql("UPDATE tool_feedback SET status = 'hidden' WHERE note = 'Hidden one'");
  const res = await handleFeedbackGet({ request: get(SLUG), env });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /public, max-age=\d+/);
  const d = await res.json();
  assert.equal(d.worked, 3); assert.equal(d.stuck, 1);
  assert.deepEqual(d.notes.map(n => n.note), ['Approved two', 'Approved one']);
  assert.deepEqual(Object.keys(d.notes[0]).sort(), ['date', 'note', 'outcome'], 'nothing about the visitor');
  assert.equal(d.notes[0].date, '2026-12-20');
  assert.equal((await handleFeedbackGet({ request: get('not-a-tool'), env })).status, 404);
});

test('spam checks: other origins, unknown tools, bad answers, long notes, wrong content type and the hidden field', async () => {
  const { db, env } = setup();
  assert.equal((await send(env, { outcome: 'worked' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await send(env, { outcome: 'worked' }, { origin: null })).status, 403, 'no origin or referer');
  assert.equal((await handleFeedbackPost({ request: post({ slug: 'not-a-tool', outcome: 'worked' }), env, now: NOW })).status, 400);
  assert.equal((await send(env, { outcome: 'maybe' })).status, 400);
  assert.equal((await send(env, { outcome: 'worked', note: 'x'.repeat(NOTE_MAX + 1) })).status, 400);
  assert.equal((await send(env, { outcome: 'worked', note: 42 })).status, 400);
  assert.equal((await send(env, { outcome: 'worked' }, { type: 'text/plain' })).status, 415);
  assert.equal((await send(env, {}, { raw: '{nope' })).status, 400);
  const bot = await send(env, { outcome: 'worked', company: 'Acme' });
  assert.equal(bot.status, 200);
  assert.equal(db.rows('SELECT * FROM tool_feedback').length, 0, 'nothing saved');
  assert.equal((await handleFeedbackPost({ request: post({ slug: SLUG, outcome: 'worked' }), env: {}, now: NOW })).status, 503);
});

test(`the rate limit stops a visitor after ${FEEDBACK_LIMIT.max} answers an hour`, async () => {
  const { env } = setup();
  for (let i = 0; i < FEEDBACK_LIMIT.max; i++) assert.equal((await send(env, { outcome: i % 2 ? 'worked' : 'stuck' })).status, 200);
  const res = await send(env, { outcome: 'worked' });
  assert.equal(res.status, 429);
  assert.ok(Number(res.headers.get('retry-after')) > 0);
  assert.equal((await send(env, { outcome: 'worked' }, { ip: '9.9.9.9' })).status, 200, 'another visitor is not affected');
});

test('before the migration has run: POST answers 503 and GET answers zeros, so the page keeps working', async () => {
  const { db, env } = setup();
  db.sql('DROP TABLE tool_feedback');
  assert.equal((await send(env, { outcome: 'worked' })).status, 503);
  const d = await (await handleFeedbackGet({ request: get(SLUG), env })).json();
  assert.deepEqual(d, { ok: true, worked: 0, stuck: 0, notes: [] });
});

test('cleanNote keeps one line of plain text', () => {
  assert.equal(cleanNote(undefined), '');
  assert.equal(cleanNote('a\u0000b\tc\u2028d'), 'a b c d');
  assert.equal(cleanNote(' '.repeat(5)), '');
  assert.equal(cleanNote(['x']), null);
});

test('the migration creates tool_feedback as schema.sql does, and is safe to run again', () => {
  const m = MIGRATIONS.find(x => x.name.startsWith('tool_feedback'));
  assert.ok(m);
  const old = new DatabaseSync(':memory:');
  assert.equal(old.prepare(m.applied).get().n, 0);
  old.exec(m.sql);
  assert.equal(old.prepare(m.applied).get().n, 1);
  const fresh = new DatabaseSync(':memory:');
  fresh.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const cols = d => d.prepare("SELECT name, type, \"notnull\", dflt_value, pk FROM pragma_table_info('tool_feedback')").all();
  assert.deepEqual(cols(old), cols(fresh));
  assert.ok(!/\b(DROP|DELETE|UPDATE|INSERT|ALTER)\b/i.test(m.sql), 'only creates');
});

test('the function routes GET and POST, and refuses other methods', async () => {
  const { env } = setup();
  assert.equal((await onRequestPost({ request: post({ slug: SLUG, outcome: 'worked' }), env })).status, 200);
  assert.equal((await onRequestGet({ request: get(SLUG), env })).status, 200);
  const r = onRequest();
  assert.equal(r.status, 405);
  assert.equal(r.headers.get('allow'), 'GET, POST');
});

test('the browser script puts server text on the page with textContent only, and shows a count only from MIN_SHOWN', () => {
  const js = readFileSync(new URL('../public/assets/did-this-work.js', import.meta.url), 'utf8');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(js));
  assert.ok(js.includes(`const MIN_SHOWN = ${MIN_SHOWN};`), 'the same threshold as lib/feedback.js');
  assert.ok(js.includes("fetch('/api/feedback'"));
});
