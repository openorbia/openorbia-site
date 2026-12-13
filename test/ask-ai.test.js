// "Ask AI about OpenOrbia" (public/assets/ask-ai.js): the two questions, the picker and what the page carries without JavaScript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { asset } from '../lib/asset-versions.js';
import { ASSISTANTS, WHO, TASK_MAX, aboutPrompt, findPrompt, cleanTask, askHref } from '../public/assets/ask-ai.js';
import { CATEGORIES, AUDIENCES } from '../public/assets/tools.js';

const file = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
import { renderAbout } from '../lib/about.js';
// on the About page since 2026-12-02 (it was the last section of the homepage)
const about = renderAbout();
const section = about.slice(about.indexOf('<section class="askai"'), about.indexOf('</section>', about.indexOf('<section class="askai"')));
const unesc = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

test('without JavaScript: every button carries the Check OpenOrbia question, shown under "See the question"', () => {
  for (const [name, base] of ASSISTANTS) {
    assert.ok(section.includes(`data-ai="${name}" href="${askHref(base, aboutPrompt()).replace(/&/g, '&amp;')}"`), name);
  }
  const shown = section.match(/<p id="askai-q">([\s\S]*?)<\/p>/)[1];
  assert.equal(unesc(shown), aboutPrompt());
  assert.ok(section.includes('<div id="askai-tools" hidden>'), 'the picker shows only once the script runs');
  assert.ok(about.includes(`<script type="module" src="${asset('ask-ai.js')}"></script>`), 'loaded as a stamped file (CSP)');
  assert.ok(!file('public/index.html').includes('askai'), 'no longer on the homepage');
  assert.ok(existsSync(new URL('../public/assets/ask-ai.js', import.meta.url)));
});

test('the Check OpenOrbia question sends the assistant to the site’s own pages and asks for quotes', () => {
  const q = aboutPrompt();
  for (const url of ['https://www.openorbia.com/llms.txt', 'https://www.openorbia.com/how-we-check/', 'https://www.openorbia.com/how-voting-works/']) assert.ok(q.includes(url), url);
  assert.match(q, /Quote the pages/);
  assert.match(q, /can anyone pay/);
});

test('the Find me a free tool question: who, the task in the visitor’s words, tools from the list only', () => {
  const q = findPrompt('job', '  practicing   job interviews.  ');
  assert.ok(q.startsWith("I'm a job seeker. I want help with: practicing job interviews.\n"));
  assert.ok(q.includes('https://www.openorbia.com/llms.txt'));
  assert.match(q, /recommend up to 3 tools from that list only/);
  assert.match(q, /If nothing on the list fits, say so/);
  assert.ok(findPrompt('', '').startsWith('I want free AI tools that fit my work.'), 'no picks: a general question');
  assert.ok(findPrompt('nobody', 'x').startsWith('I want help with: x.'), 'an unknown key is ignored');
  assert.equal(cleanTask('a\nb'.repeat(200)).length, TASK_MAX, 'one line, capped');
  for (const [name, base] of ASSISTANTS) assert.ok(new URL(askHref(base, q)).searchParams.get('q') === q, name);
});

test('the picker offers the three Launch Week categories and only known audiences, as in the page', () => {
  const keys = WHO.map(([k]) => k);
  for (const k of Object.keys(CATEGORIES)) assert.ok(keys.includes(k), k);
  for (const k of keys) assert.ok(Object.hasOwn(CATEGORIES, k) || Object.hasOwn(AUDIENCES, k), k);
  const options = [...section.matchAll(/<option value="([a-z]*)">([^<]+)<\/option>/g)].map(m => m[1]);
  assert.deepEqual(options, ['', ...keys]);
  assert.ok(section.includes(`maxlength="${TASK_MAX}"`));
  assert.ok(section.includes('<label for="askai-who">') && section.includes('<label for="askai-task">'), 'labelled controls');
});
