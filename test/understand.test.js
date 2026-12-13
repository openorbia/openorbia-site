import { test } from 'node:test';
import assert from 'node:assert/strict';
import { understand, understoodLabels, understoodTools } from '../lib/understand.js';
import { renderToolsPage } from '../lib/tools-page.js';
import { TOPICS } from '../public/assets/tools.js';
import { TASK_LABELS } from '../lib/compare-index.js';

const names = q => understoodTools(understand(q)).map(p => p.tool.name);

test('a sentence is read as an audience, topics and must-haves', () => {
  const u = understand('I run a small bakery and want to answer customer emails');
  assert.equal(u.for, 'biz');
  assert.deepEqual(u.topics, ['email']);
  assert.deepEqual(understoodLabels(u), ['For small businesses', 'Handle email']);
  const v = understand('transcribe my podcast offline without a credit card');
  assert.equal(v.for, 'creators');
  assert.deepEqual(v.topics, ['transcription']);
  assert.ok(v.must.nocard && v.must.mine);
  assert.equal(understand(''), null);
  assert.equal(understand('zzzqq'), null);
});

test('must-haves are hard filters, and every result says why it fits', () => {
  const picks = understoodTools(understand('transcribe my meetings offline with no credit card'));
  assert.ok(picks.length > 0);
  for (const { tool, why } of picks) {
    assert.equal(tool.facts.cardRequired, 'no', tool.name);
    assert.match(tool.facts.dataLocation, /^(Runs on your computer|Your server)/, tool.name);
    assert.ok(why.includes('No card needed') && why.length >= 2, tool.name);
  }
  for (const { tool } of understoodTools(understand('build a website with no install'))) assert.equal(tool.facts.setup, 'Browser, ready to use', tool.name);
  for (const { tool } of understoodTools(understand('open source tool to make images'))) assert.equal(tool.badge, 'os', tool.name);
});

test('the results fit the task', () => {
  assert.ok(names('I run a small bakery and want to answer customer emails').includes('Inbox Zero'));
  assert.ok(names('test my chatbot for prompt injection').slice(0, 6).includes('garak'));
  assert.ok(!understand('test my chatbot for prompt injection').topics.includes('chatbot-builder'), 'testing a chatbot is not building one');
  assert.ok(names('translate research papers privately').includes('Argos Translate'), 'a topic also counts from the tool’s own description');
  assert.ok(names('help me write a cover letter').length > 0);
  assert.ok(!understand('write code for my app').topics.includes('writing'), '"write code" is about code');
});

test('every topic it reads is one the site uses, with a label', () => {
  const used = new Set(Object.values(TOPICS).flat());
  for (const q of ['emails', 'chatbot for my site', 'transcribe', 'meetings', 'documents', 'automate', 'agents', 'chat with', 'open models', 'social media',
    'web search', 'images', 'text to speech', 'music', 'videos', 'job search', 'resume', 'cover letter', 'job applications', 'interview', 'linkedin',
    'jailbreaks', 'guardrails', 'siem', 'alerts', 'pentest', 'code', 'code review', 'browser automation', 'seo', 'grammar', 'translate', 'calendar']) {
    const u = understand(q);
    assert.ok(u && u.topics.length, q);
    for (const k of u.topics) assert.ok(TASK_LABELS[k] && used.has(k), `${q}: ${k}`);
  }
});

test('the Tools page: a name or an exact search is unchanged; a sentence shows what it was read as and why each tool fits', () => {
  const plain = renderToolsPage('?q=ollama');
  assert.ok(!plain.includes('We read this as') && !plain.includes('Why it fits'));
  const html = renderToolsPage('?q=' + encodeURIComponent('I run a small bakery and want to answer customer emails'));
  assert.match(html, /We read this as: <span class="tg">For small businesses<\/span> <span class="tg">Handle email<\/span>/);
  assert.match(html, /\d+ tools? fits? “I run a small bakery/);
  assert.ok(html.includes('raw=1">Search the exact words instead'));
  assert.ok(html.includes('<p class="tp-why"><b>Why it fits:</b> Handle email'));
  // the page's own chips still apply: open source only
  const os = renderToolsPage('?q=' + encodeURIComponent('I want notes from our weekly team meetings') + '&os=1');
  const cards = os.split('<li class="tp-card">').slice(1);
  assert.ok(os.includes('We read this as') && cards.length > 0);
  for (const c of cards) assert.ok(c.includes('class="tg os"'), 'open source only');
  // nothing understood: the closest matches, as before
  assert.ok(!renderToolsPage('?q=zzzqq+nothing').includes('We read this as'));
  // what was typed is escaped
  assert.ok(!renderToolsPage('?q=' + encodeURIComponent('<script>alert(1)</script> emails')).includes('<script>alert'));
});
