// GitHub stars of the Launch List tools, for the pill "★ <stars> GitHub stars across the free AI tools we list" on the homepage and
// "Home to free AI tools with 1.8M+ GitHub stars" on the Launch List. The stars are the tools' own, counted on GitHub
// (data/stars.json, written by scripts/fetch-stars.mjs); the wording always says so and never presents them as
// OpenOrbia's users. build:home writes the lines into the pages, and a test fails when they fall behind the data.

import { formatChecked, needsPaidService } from '../public/assets/facts.js';

// 1,830,038 -> "1.8M+", 263,001 -> "263k+": always rounded down, so the line never claims more than the count
export function starLabel(n) {
  if (n >= 1e6) return `${Math.floor(n / 1e5) / 10}M+`;
  if (n >= 1e3) return `${Math.floor(n / 1e3)}k+`;
  return String(n);
}

// tools: the Launch List (public/assets/tools.js TOOLS); data: { checked: 'YYYY-MM-DD', stars: { 'owner/repo': n } }
export function starStats(tools, data) {
  const stars = (data && data.stars) || {};
  const counted = tools.filter(t => Number.isInteger(stars[t.repo]) && stars[t.repo] >= 0);
  const total = counted.reduce((sum, t) => sum + stars[t.repo], 0);
  const top = [...counted].sort((a, b) => stars[b.repo] - stars[a.repo]).slice(0, 2).map(t => t.name);
  // free: the tools that run without a required paid service, the number the Launch List's headline uses
  return { tools: tools.length, free: tools.filter(t => !needsPaidService(t.facts)).length, counted: counted.length, total, label: starLabel(total), top, checked: formatChecked(data && data.checked) };
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// the homepage, under the hero buttons: one glowing pill with the tools' GitHub stars, no tool counts (the founder's choice,
// 2026-11-29; the counts are on the Launch List and the About page). The date the stars were counted stays visible on the page.
// "★ 2M+ GitHub stars across the free AI tools listed on OpenOrbia.   Count checked November 29, 2026."
// "Nov 29, 2026" -> "November 29, 2026"
const LONG = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };
const longDate = d => String(d).replace(/^[A-Z][a-z]{2}/, m => LONG[m] || m);
export function homeStarsHtml(s) {
  const date = s.checked ? `<small>Count checked ${esc(longDate(s.checked))}.</small>` : '';
  return `<p class="proof"><span class="proof-main"><span class="proof-star" aria-hidden="true">★</span><span><b>${s.label} GitHub stars</b> across the free AI tools listed on OpenOrbia.</span>${date}</span></p>`;
}

// the Launch List, under its intro
export const listStarsHtml = s => `<p class="stars-line">Home to free AI tools with ${s.label} GitHub stars <span>· counted on GitHub, ${esc(s.checked)}</span></p>`;
