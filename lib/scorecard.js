// OpenSSF Scorecard: an independent, automated security-health score (0 to 10) for open-source repositories, published by the Open
// Source Security Foundation (Linux Foundation). scripts/fetch-scorecard.mjs reads the public REST API (https://api.scorecard.dev,
// "Scorecard REST API" in github.com/ossf/scorecard's README; data licensed CDLA Permissive 2.0) during the Monday data refresh
// (.github/workflows/refresh-data.yml), which opens a pull request a person reads and merges, and saves data/scorecard.json.
//
// A tool page shows it as an outside signal beside "Not a security audit", never as our check and never as an audit: the score
// rates how a project is maintained (code review, branch protection, pinned dependencies...), not whether the tool is safe to use.
// Shown only when the scan is recent (FRESH_DAYS); an old or missing scan shows nothing.

import data from '../data/scorecard.json' with { type: 'json' };

export const FRESH_DAYS = 120;
export const SCORECARD_NOTE = 'An independent, automated score of how the project is maintained (code review, pinned dependencies, security policy and more). It is not an audit and does not mean the tool is safe.';
const ISO = /^\d{4}-\d{2}-\d{2}/;

export const viewerUrl = repo => `https://scorecard.dev/viewer/?uri=github.com/${repo}`;

// one API answer (the Scorecard JSON v2 result: top-level "score" and "date") -> { score, date } or null
export function parseResult(json) {
  if (!json || typeof json !== 'object') return null;
  const score = Number(json.score);
  const date = String(json.date || '').slice(0, 10);
  if (!Number.isFinite(score) || score < 0 || score > 10 || !ISO.test(date)) return null;
  return { score: Math.round(score * 10) / 10, date };
}

// -> { score: 6.4, date: '2026-12-22', label: 'Dec 22, 2026', url } for a tool with a recent scan, else null
export function scorecardFor(tool, now = Date.now(), d = data) {
  if (!tool || !tool.repo || !d || !d.scores) return null;
  const r = d.scores[tool.repo];
  if (!r || !Number.isFinite(r.score) || !ISO.test(r.date || '')) return null;
  const at = Date.parse(`${r.date.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(at) || now - at > FRESH_DAYS * 864e5 || at - now > 2 * 864e5) return null;
  const label = new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return { score: r.score, date: r.date.slice(0, 10), label, url: viewerUrl(tool.repo) };
}
