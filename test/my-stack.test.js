// Shared "My free AI stack" pages (lib/my-stack.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readStack, renderMyStack, myStackResponse, stackUrl, STACK_MAX } from '../lib/my-stack.js';
import { canonicalRedirect } from '../lib/security-headers.js';
import { TOOLS } from '../public/assets/tools.js';

const q = s => new URLSearchParams(s);

test('only listed tools are kept, once each, in order, and at most 24', () => {
  const { tools } = readStack(q('t=n8n,nope-not-a-tool,ollama,n8n,../x,<b>'));
  assert.deepEqual(tools.map(t => t.slug), ['n8n', 'ollama']);
  assert.equal(readStack(q(`t=${TOOLS.slice(0, 40).map(t => t.slug).join(',')}`)).tools.length, STACK_MAX.tools);
});

test('the visitor-written name is cleaned, cut to 40 characters and escaped, and the page says OpenOrbia did not write it', async () => {
  const s = readStack(q(`n=${encodeURIComponent('<script>alert(1)</script>\u202e  My   stack' + 'x'.repeat(60))}&t=n8n`));
  assert.ok(s.name.length <= 40 && !s.name.includes('\u202e') && !s.name.includes('  '));
  const html = renderMyStack(s);
  assert.ok(!html.includes('<script>alert') && html.includes('&lt;script&gt;'));
  assert.ok(html.includes('not by OpenOrbia') && html.includes('nothing about this stack is stored'.replace(/^n/, 'N')));
});

test('a shared stack shows each tool\'s checked facts, is noindex and points search engines at /stack/', async () => {
  const res = myStackResponse({ request: new Request(stackUrl('Writing', ['n8n', 'ollama'])) });
  assert.equal(res.headers.get('x-robots-tag'), 'noindex');
  const html = await res.text();
  assert.ok(html.includes('<h1>Writing</h1>') && html.includes('href="/tool/n8n/"') && html.includes('href="/tool/ollama/"'));
  assert.ok(html.includes('canonical" href="https://www.openorbia.com/stack/"') && html.includes('noindex'));
  assert.ok(html.includes('/compare/?tools=n8n,ollama'));
  const none = await myStackResponse({ request: new Request('https://www.openorbia.com/my-stack/?t=nope') }).text();
  assert.ok(none.includes('no tools that are still on OpenOrbia'));
});

test('the address keeps its query through the slash redirect, and My Workspace offers the share link', () => {
  assert.equal(canonicalRedirect(new Request('https://www.openorbia.com/my-stack?t=n8n')).headers.get('location'), '/my-stack/?t=n8n');
  const ws = readFileSync(new URL('../public/assets/workspace.js', import.meta.url), 'utf8');
  assert.ok(ws.includes('/my-stack/?') && ws.includes("button('Share link'"));
  assert.match(stackUrl('A b', ['n8n']), /^https:\/\/www\.openorbia\.com\/my-stack\/\?n=A\+b&t=n8n$/);
});
