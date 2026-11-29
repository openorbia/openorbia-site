// "Paid parts and sources" on tool pages: its boxes take the full width, one per row. With an auto-fit grid, the full-width "Helps you"
// box kept every column alive, so "Paid service" was squeezed into one narrow column and its text broke mid-word (fixed 2026-11-28).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderTool } from '../lib/tool-pages.js';
import { toolBySlug } from '../public/assets/tools.js';

const css = readFileSync(new URL('../public/assets/launch.css', import.meta.url), 'utf8');

test('the Paid parts boxes stack full width, and long text wraps at word boundaries first', () => {
  assert.ok(css.includes('.docs-facts .facts{grid-template-columns:minmax(0,1fr)}'));
  assert.ok(!/\.docs-facts \.facts\{grid-template-columns:repeat\(auto-fit/.test(css), 'no auto-fit columns that squeeze the first box');
  assert.ok(css.includes('.docs-facts .facts dd{overflow-wrap:break-word}'));
  const html = renderTool(toolBySlug('vane'));
  assert.ok(html.includes('<div><dt>Paid service</dt>') && html.includes('<div class="wide"><dt>Helps you</dt>'), 'the two boxes this is about');
});
