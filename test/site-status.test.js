// "Site up" on tool pages (lib/site-status.js), filled weekly by scripts/check-sites.mjs in the Monday data refresh.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteState, siteUpLabel, siteUrl, FRESH_DAYS } from '../lib/site-status.js';
import data from '../data/site-status.json' with { type: 'json' };

const d = { checkedOn: '2027-01-04', sites: { a: 'up', b: 'down', c: 'unsure' } };
const NOW = Date.parse('2027-01-06T12:00:00Z');

test('an answer is up (2xx/3xx), down (404, 410, no such host) or unsure (bot checks, timeouts, server errors)', () => {
  assert.equal(siteState({ status: 200 }), 'up');
  assert.equal(siteState({ status: 301 }), 'up');
  assert.equal(siteState({ status: 404 }), 'down');
  assert.equal(siteState({ status: 0, code: 'ENOTFOUND' }), 'down');
  assert.equal(siteState({ status: 403 }), 'unsure');
  assert.equal(siteState({ status: 0, code: 'timeout' }), 'unsure');
});

test('only a site that answered at a recent check is labeled; down, unsure, stale or missing say nothing', () => {
  assert.equal(siteUpLabel('a', NOW, d), 'Jan 4');
  assert.equal(siteUpLabel('b', NOW, d), '');
  assert.equal(siteUpLabel('c', NOW, d), '');
  assert.equal(siteUpLabel('zzz', NOW, d), '');
  assert.equal(siteUpLabel('a', NOW + (FRESH_DAYS + 1) * 864e5, d), '');
  assert.equal(siteUpLabel('a', NOW, { checkedOn: null, sites: {} }), '');
});

test('the site checked is the website, else the GitHub repository; the file and the refresh workflow are wired up', () => {
  assert.equal(siteUrl({ website: 'https://x.dev', repo: 'o/r' }), 'https://x.dev');
  assert.equal(siteUrl({ repo: 'o/r' }), 'https://github.com/o/r');
  assert.ok('checkedOn' in data && typeof data.sites === 'object');
  const yml = readFileSync(new URL('../.github/workflows/refresh-data.yml', import.meta.url), 'utf8');
  assert.ok(yml.includes('npm run check:sites'));
  const pages = readFileSync(new URL('../lib/tool-pages.js', import.meta.url), 'utf8');
  assert.ok(pages.includes('Site up · checked'));
});
