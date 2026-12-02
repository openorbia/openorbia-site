// The "Find my free setup" line says the tools were checked against their docs, in every copy; the Launch List badge drops "Preview".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENUS } from '../lib/header.js';
import { renderContact } from '../lib/contact.js';
import { renderToolsPage } from '../lib/tools-page.js';

const file = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const NEW = "We reply with a free setup from tools we've checked against their docs.";
const STATIC = ['public/index.html', 'public/404.html'];

test('the Find my free setup line reads the new copy on /contact/, no page keeps the old one, and the Tools menu links it', () => {
  assert.ok(MENUS.tools.includes('<a href="/request/">Find my free setup</a>'), 'the Tools menu links it (its feature card is Search all tools since 2026-12-02)');
  for (const page of STATIC) assert.ok(!file(page).includes('a free setup we have checked'), page);
  const contact = renderContact();
  assert.ok(contact.includes("we reply with a free setup from tools we've checked against their docs."));
  assert.ok(!contact.includes('a free setup we have checked'));
});

test('the one directory is /tools/, called All tools; the old Launch List name and its Preview badge are gone from it', () => {
  const html = renderToolsPage();
  assert.ok(html.includes('aria-current="true">All tools</a>'));
  assert.ok(!html.includes('Launch List') && !html.includes('Preview'));
});
