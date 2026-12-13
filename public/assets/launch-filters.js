// The Launch List filters and what goes in the address bar for them, as plain functions so the page and the tests share them.
//
//   /tools/?for=job&setup=browser&free=1     for = category (biz | job | sec) or a live audience (dev | research, see AUDIENCES in tools.js), setup = browser | desktop | selfhost,
//                                                  free: Runs free is ON by default (tools that need a paid service are
//                                                  hidden); free = 0 shows them too, free = 1 (older links) is the default,
//                                                  os = 1 (open source only), local = 1 (works with local AI), q = search text
// The older links ending in #biz / #job / #sec (they are in public posts) still work: a hash is read when there is no ?for=.

import { FOR_OPTIONS, inAudience } from './tools.js?v=20561d282c';
import { needsPaidService } from './facts.js?v=3513624924';

// The three ways to get started, in the words people use; the keys are what goes in the URL
// The ways to order the list (sort= in the address): the default is the list's own order
export const SORTS = { verified: 'Recently verified', new: 'Newest additions', az: 'A to Z' };

export const SETUP_FILTERS = { browser: 'No install', desktop: 'Desktop app', selfhost: 'Self-hosted' };   // 'Self-hosted' since 2026-12-01, the same word as the menus and /collection/self-hosted/
const SETUP_KEY = { 'Browser, ready to use': 'browser', 'Desktop app': 'desktop', 'Install & self-host': 'selfhost' };
// own keys only: "constructor" or "__proto__" in the data or in a URL must never match a table lookup
const own = (table, key) => typeof key === 'string' && Object.hasOwn(table, key);
export const setupKey = facts => (own(SETUP_KEY, facts && facts.setup) ? SETUP_KEY[facts.setup] : '');

// The defaults: the runs-free view, so a tool that needs a paid service is never in the default list or count
export const emptyFilters = () => ({ for: 'all', setup: '', free: true, os: false, local: false, q: '', sort: '' });

// location.search (and location.hash) -> a filter state. Anything not recognised is ignored.
export function parseFilters(search = '', hash = '') {
  const p = new URLSearchParams(search);
  const state = emptyFilters();
  const fromHash = String(hash).replace(/^#/, '');
  const cat = p.get('for');
  if (own(FOR_OPTIONS, cat)) state.for = cat;
  else if (!p.has('for') && own(FOR_OPTIONS, fromHash)) state.for = fromHash;
  const setup = p.get('setup');
  if (own(SETUP_FILTERS, setup)) state.setup = setup;
  state.free = p.get('free') !== '0';
  state.os = p.get('os') === '1';
  state.local = p.get('local') === '1';
  state.q = (p.get('q') || '').trim().slice(0, 80);
  const sort = p.get('sort');
  if (own(SORTS, sort)) state.sort = sort;
  return state;
}

// a filter state -> '' (nothing set) or '?for=job&setup=browser&...' with only what differs from the defaults
export function filterQuery(state) {
  const p = new URLSearchParams();
  if (state.for !== 'all' && own(FOR_OPTIONS, state.for)) p.set('for', state.for);
  if (own(SETUP_FILTERS, state.setup)) p.set('setup', state.setup);
  if (!state.free) p.set('free', '0');
  if (state.os) p.set('os', '1');
  if (state.local) p.set('local', '1');
  if (state.q && state.q.trim()) p.set('q', state.q.trim().slice(0, 80));
  if (own(SORTS, state.sort)) p.set('sort', state.sort);
  const s = p.toString();
  return s ? `?${s}` : '';
}

// Does a Launch List row [name, repo, description, category, badge, license, local AI, founder, facts] pass the filters?
export function matchesRow(t, state) {
  const [name, repo, desc, category, badge, , local, , facts] = t;
  if (state.for !== 'all' && !inAudience(state.for, name, category)) return false;
  if (state.setup && setupKey(facts) !== state.setup) return false;
  if (state.free && needsPaidService(facts)) return false;
  if (state.os && badge !== 'os') return false;
  if (state.local && !local) return false;
  const q = String(state.q || '').trim().toLowerCase();
  if (!q) return true;
  // the search looks in the name, the repo, the description and the plain-language task line ("Tailor your resume to each job...")
  const hay = `${name} ${repo} ${desc} ${(facts && facts.task) || ''}`.toLowerCase();
  if (hay.includes(q)) return true;
  // A sentence ("find a free ai tool for my job") rarely appears word for word, so each meaningful word must appear somewhere;
  // filler words and the words every tool here shares (free, ai, tool) are skipped. Nothing meaningful left: nothing is filtered.
  return searchWords(q).every(w => hay.includes(w));
}

// How many of the search's meaningful words a row contains (the Tools page uses it to show the closest matches when no tool has all of them)
export function rowWordHits(t, q) {
  const [name, repo, desc, , , , , , facts] = t;
  const hay = `${name} ${repo} ${desc} ${(facts && facts.task) || ''}`.toLowerCase();
  return searchWords(String(q || '').trim().toLowerCase()).filter(w => hay.includes(w)).length;
}

// The meaningful words of a search, each cut back to its stem so "documents", "summarize" and "generator" also find "document",
// "summarizes" and "generates" (a stem is kept at 4 letters or more)
export function searchWords(q) {
  return q.split(/[^a-z0-9+#.]+/).filter(w => w && !FILLER.has(w)).map(stem);
}
const stem = w => {
  let x = w;
  for (const suf of ['ers', 'ing', 'er', 'or', 'es', 'ed', 's', 'e']) if (x.length - suf.length >= 4 && x.endsWith(suf)) { x = x.slice(0, -suf.length); break; }
  return x;
};

const FILLER = new Set(['a', 'an', 'the', 'for', 'to', 'of', 'in', 'on', 'with', 'and', 'or', 'my', 'me', 'i', 'is', 'are', 'that', 'can', 'do', 'it', 'find', 'need', 'want', 'looking', 'some', 'any', 'best', 'good', 'free', 'ai', 'tool', 'tools', 'app', 'apps', 'use', 'using', 'get', 'help']);

// Order rows [name, repo, description, category, badge, license, local AI, founder, facts] for `sort`; the default order is left as it is.
//   verified: the most recently docs-checked first (facts.lastChecked, a tool with no date last)
//   new:      the most recently added first (`added` maps a slug to the day it joined the list; within a day, later in the list is newer)
//   az:       by name
// Ties keep the list's own order, so the result never jumps around. `slug` turns a name into its slug.
export function sortRows(rows, sort, added = {}, slug = n => n) {
  if (!own(SORTS, sort)) return rows;
  const idx = new Map(rows.map((r, i) => [r, i]));
  const by = {
    verified: (a, b) => String((b[8] && b[8].lastChecked) || '').localeCompare(String((a[8] && a[8].lastChecked) || '')) || idx.get(a) - idx.get(b),
    new: (a, b) => String(added[slug(b[0])] || '').localeCompare(String(added[slug(a[0])] || '')) || idx.get(b) - idx.get(a),
    az: (a, b) => a[0].localeCompare(b[0], 'en', { sensitivity: 'base' }) || idx.get(a) - idx.get(b),
  };
  return [...rows].sort(by[sort]);
}
