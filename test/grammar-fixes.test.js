// Grammar and wording fixes from the 2026-12-03 proofread of every page: these must not come back
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const libText = readdirSync(new URL('../lib/', import.meta.url)).filter(f => f.endsWith('.js')).map(f => file(`lib/${f}`)).join('\n');
const data = ['public/assets/tools.js', 'data/free-facts.json', 'data/launches.json', 'public/llms.txt', 'public/llms-full.txt'].map(file).join('\n');
const all = libText + '\n' + data + '\n' + file('public/index.html') + '\n' + file('SECURITY.md');

test('known typos and unclear sentences are gone from the copy and the data', () => {
  for (const bad of ['billed per token on pay as you go', 'None needed; AI steps', 'Optional OpenAI key for AI features', 'Main mode: a Claude Code', 'it receives what it writes from',
    'Ollama is the only one or you tick it', '(can turn off)', 'AI agents a human approves', 'ruled it out of featuring', 'It needs a payment card, for the paid service',
    'practising', 'it will always be labelled', 'unwanted behaviour', 'HuggingFace', 'Cannot see your task', 'How we verify tools', 'ready to paste. Paste a badge',
    'RSS and JSON feeds', 'Contact details for tools', 'Free, optional paid parts', 'Stuck installing', 'for chat with local AI', 'Launch-week makers'])
    assert.ok(!all.includes(bad), `still present: ${bad}`);
});

test('the corrected wording is in place', () => {
  assert.ok(data.includes('billed per token on a pay-as-you-go basis'));
  assert.ok(data.includes('Offline desktop app for chatting with local AI models.'));
  assert.ok(data.includes('cover letters and resumes.'), 'one spelling, with a final period');
  assert.ok(!/résumé/.test(data), 'resume is spelled without accents everywhere');
  assert.ok(libText.includes('Every tool is open source or has a real free plan with no trial and no card to sign up, and the catch and any paid service the tool needs are shown up front.'));
  assert.ok(file('public/index.html').includes('Can’t find your task?'));
  assert.ok(libText.includes('<h1>Will it run on <em>my PC?</em></h1>'));
});

test('"Launch Week" is capitalized as a name in the maker copy', () => {
  const makers = file('lib/makers.js').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/launch weeks?\b/.test(makers.replace(/launch-week/g, '')), 'no lowercase "launch week" in the maker page copy');
});
