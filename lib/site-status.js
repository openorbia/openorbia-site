// "Site up": whether each tool's own site (its website, or its GitHub repository when it has none) answered at the last weekly check.
// scripts/check-sites.mjs fills data/site-status.json during the Monday data refresh (.github/workflows/refresh-data.yml), which
// opens a pull request a person reads and merges. A tool page shows "Site up · checked <date>" only when the last check is recent and
// the site answered; a site that was down or would not say shows nothing here (the weekly dead-link watch reports those to us).

import data from '../data/site-status.json' with { type: 'json' };
import { classify } from './link-check.js';

export const FRESH_DAYS = 21;   // older than three weekly runs: say nothing rather than something stale
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// a probe result ({ status, code }) -> 'up' | 'down' | 'unsure'
export const siteState = r => ({ ok: 'up', dead: 'down' }[classify(r)] || 'unsure');

// -> "Dec 28" when the tool's site answered at a recent check, else ''
export function siteUpLabel(slug, now = Date.now(), d = data) {
  if (!d || !ISO.test(d.checkedOn || '') || !d.sites || d.sites[slug] !== 'up') return '';
  const at = Date.parse(`${d.checkedOn}T12:00:00Z`);
  if (now - at > FRESH_DAYS * 864e5 || at - now > 864e5) return '';
  return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export const siteUrl = tool => tool.website || (tool.repo ? `https://github.com/${tool.repo}` : '');
