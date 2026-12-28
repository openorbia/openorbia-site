// Tagged links to the maker's own site in each maker kit, and the UTM builder opening pre-filled from the kit (2026-12-27).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderKit, taggedSiteUrl, utmBuilderLink, UTM_CHANNELS } from '../lib/launch-kit.js';

const launch = { slug: 'demo', name: 'Demo', launch_week: 6, launch_date: '2026-12-28', category: 'biz', website_url: 'https://demo.example/app?ref=1#top', tagline: 't', description: 'd' };
const now = Date.parse('2026-12-29T12:00:00Z');

test('tagged links keep the page, its query and fragment, and add source, medium and campaign', () => {
  const u = new URL(taggedSiteUrl(launch.website_url, 'x', 'social'));
  assert.equal(u.origin + u.pathname, 'https://demo.example/app');
  assert.equal(u.hash, '#top');
  assert.equal(u.searchParams.get('ref'), '1');
  assert.deepEqual(['utm_source', 'utm_medium', 'utm_campaign'].map(k => u.searchParams.get(k)), ['x', 'social', 'openorbia_launch']);
});

test('no tagged links for code hosts, bad or missing addresses', () => {
  for (const s of ['https://github.com/a/b', 'https://huggingface.co/x', 'javascript:alert(1)', 'not a url', '', undefined]) assert.equal(taggedSiteUrl(s, 'x', 'social'), null, String(s));
  assert.ok(!renderKit({ launch: { ...launch, website_url: 'https://github.com/a/b' }, now }).includes('kit-utm-h'));
});

test('the kit shows one copyable link per channel and a pre-filled builder link', () => {
  const html = renderKit({ launch, now });
  assert.ok(html.includes('id="kit-utm-h">Tagged links to your site'));
  for (const [, source] of UTM_CHANNELS) assert.ok(html.includes(`id="kit-utm-${source}"`), source);
  assert.ok(html.includes('utm_source=reddit&amp;utm_medium=social&amp;utm_campaign=openorbia_launch'));
  assert.equal(utmBuilderLink('https://demo.example/'), '/tools/utm-builder/?page=https%3A%2F%2Fdemo.example%2F&campaign=openorbia_launch');
  assert.ok(html.includes('href="/tools/utm-builder/?page=https%3A%2F%2Fdemo.example%2Fapp%3Fref%3D1%23top&amp;campaign=openorbia_launch"'));
});

test('the builder pre-fills from plain names only, into form values, never as HTML', () => {
  const js = readFileSync('public/assets/utm-builder.js', 'utf8');
  assert.match(js, /q\.get\('page'\)/);
  assert.ok(!/innerHTML/.test(js));
});
