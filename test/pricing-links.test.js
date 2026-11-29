// "Where the paid parts are priced" on tool pages (lib/pricing-links.js): the providers a tool's facts name, linked to their own pricing
// pages, with no cost estimate
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROVIDERS, PRICING_CHECKED, pricedProviders, renderPricingLinks } from '../lib/pricing-links.js';
import { renderTool } from '../lib/tool-pages.js';
import { TOOLS, toolBySlug } from '../public/assets/tools.js';
import { formatChecked } from '../public/assets/facts.js';

const names = slug => pricedProviders(toolBySlug(slug)).map(p => p.name);

test('every provider link is https, unique, and dated', () => {
  assert.ok(formatChecked(PRICING_CHECKED));
  for (const p of PROVIDERS) assert.match(p.url, /^https:\/\/[a-z0-9.-]+\//, p.name);
  assert.equal(new Set(PROVIDERS.map(p => p.url)).size, PROVIDERS.length);
  // the old addresses that no longer show API prices are not used
  for (const old of ['https://openai.com/api/pricing/', 'https://groq.com/pricing', 'https://ai.google.dev/gemini-api/docs/pricing']) assert.ok(!PROVIDERS.some(p => p.url === old), old);
});

test('matching: only providers the facts name; a Claude Code login is not an API; Claude plans get the plans page', () => {
  assert.deepEqual(names('librechat'), ['OpenAI API', 'Anthropic Claude API']);
  assert.deepEqual(names('vane'), ['OpenAI API', 'Anthropic Claude API', 'Groq'], '"Claude" alone means the API');
  assert.deepEqual(names('myresumo'), ['OpenAI API', 'DeepSeek API']);
  assert.deepEqual(names('ai-job-search'), ['Anthropic Claude API', 'Claude plans']);
  assert.deepEqual(names('pentestgpt'), [], 'a Claude Code or Codex login is not a priced API we link');
  assert.deepEqual(names('pyrit'), ['OpenAI API', 'Azure OpenAI']);
  assert.deepEqual(names('jobsync-service'), ['Airtable']);
  for (const t of TOOLS.filter(t => !t.facts.paidDeps || t.facts.paidDeps.level === 'none')) assert.deepEqual(pricedProviders(t), [], t.slug);
  assert.deepEqual(pricedProviders({ facts: { paidDeps: { level: 'optional', what: 'OpenAI' } } }).map(p => p.name), ['OpenAI API']);
  assert.deepEqual(pricedProviders({ facts: {} }), []);
});

test('the section: the tool\'s own words, every matched pricing link, no cost estimate, and none where nothing matches', () => {
  const t = toolBySlug('myresumo');
  const html = renderPricingLinks(t);
  assert.ok(html.includes('This tool needs a paid service'), 'required');
  assert.ok(html.includes("We don't estimate a monthly cost"));
  for (const p of pricedProviders(t)) assert.ok(html.includes(`<a href="${p.url}" target="_blank" rel="noopener">`), p.name);
  assert.ok(!/\$\s?\d/.test(html), 'no prices or estimates');
  assert.ok(renderPricingLinks(toolBySlug('librechat')).includes('Paying is optional'));
  assert.equal(renderPricingLinks(toolBySlug('pentestgpt')), '');
  assert.ok(renderPricingLinks(toolBySlug('vane')).includes('>Groq models and prices ↗</a>'), 'Groq links its models page by name');
  // on the tool page, right after the facts box
  const page = renderTool(toolBySlug('librechat'));
  assert.ok(page.indexOf('id="pricing-h"') > page.indexOf('class="ffacts'), 'after the Free facts');
  assert.ok(!renderTool(toolBySlug('pentestgpt')).includes('pricing-h'));
});
