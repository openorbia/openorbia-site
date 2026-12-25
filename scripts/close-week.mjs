#!/usr/bin/env node
// Adds the launches of every closed Launch Week that are not in the /tools/ directory yet (the founder's rule, 2026-12-21; the check
// is test/launched-in-directory.test.js). Each new directory entry is built only from the tool's launch entry in data/launches.json,
// whose free facts were checked against its docs before launch: the facts, license, links and logo are copied, never written anew.
// Two things are a first guess for a person to check in the pull request: the topics (from words in the tagline and description) and
// the one-line task (the launch tagline). Writes public/assets/tools.js and data/free-facts.json, and prints a Markdown report.
//
//   node scripts/close-week.mjs [--dry]     (npm run close:week)      Run weekly by .github/workflows/close-week.yml

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchClosesAt } from '../lib/time.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const toolsPath = join(root, 'public', 'assets', 'tools.js'), factsPath = join(root, 'data', 'free-facts.json');
const SITE = 'https://www.openorbia.com';
export const COUNT_PINS = ['access-type.test.js', 'facts.test.js', 'freshness.test.js', 'launch-filters.test.js', 'preview-and-docs.test.js', 'tools.test.js'];

// words -> topic, first match wins its topic; a tool gets at most 3 topics, else one by category
export const TOPIC_WORDS = [
  [/transcri|speech[- ]to[- ]text|subtitle/i, 'transcription'], [/translat/i, 'translation'], [/text[- ]to[- ]speech|\btts\b|voice|audiobook/i, 'speech'],
  [/r[ée]sum[ée]|\bcv\b/i, 'resume'], [/job (search|board|hunt)|job seekers?|applications?\b/i, 'job-search'], [/interview/i, 'interview'],
  [/meeting/i, 'meetings'], [/e-?mail|inbox/i, 'email'], [/social media|\bposts?\b/i, 'social'], [/\bseo\b/i, 'seo'],
  [/background|image|photo|picture/i, 'images'], [/video/i, 'video'], [/music|song|stems?\b/i, 'music'],
  [/pentest|penetration|red team/i, 'pentest'], [/prompt injection|jailbreak|guardrail/i, 'llm-safety'], [/eval|benchmark|red-teaming|llm test/i, 'llm-testing'],
  [/\bcode\b|coding|developer|\bide\b|terminal/i, 'code'], [/agent/i, 'agents'], [/automat|workflow/i, 'automation'],
  [/\bpdf\b|document|notes?\b/i, 'documents'], [/search/i, 'search'], [/\bchat/i, 'chat'], [/browser extension|chrome extension/i, 'browser'],
  [/local(ly)? (model|ai)|offline|on your (own )?(computer|device|machine)/i, 'local-ai'],
];
const CATEGORY_TOPIC = { biz: 'automation', job: 'job-search', sec: 'llm-safety', dev: 'code' };

export function guessTopics(l) {
  const text = `${l.tagline} ${l.description}`, out = [];
  for (const [re, topic] of TOPIC_WORDS) if (re.test(text) && !out.includes(topic)) out.push(topic);
  const local = out.includes('local-ai') && !out.slice(0, 3).includes('local-ai');   // keep local-ai when it fits, it drives a filter
  const pick = out.filter(t => t !== 'local-ai').slice(0, local || out.includes('local-ai') ? 2 : 3);
  if (out.includes('local-ai')) pick.push('local-ai');
  return pick.length ? pick : [CATEGORY_TOPIC[l.category] || 'automation'];
}

const slugOf = name => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const firstSentence = s => { const p = String(s || '').split(/\n\n/)[0].trim(); const m = p.match(/^.+?[.!?](\s|$)/); return (m ? m[0] : p).trim(); };
const repoOf = l => (l.repo_url && /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(l.repo_url)) ? l.repo_url.replace(/^https:\/\/github\.com\//, '').replace(/\/+$/, '').split('/').slice(0, 2).join('/')
  : `web:${new URL(l.website_url).hostname.replace(/^www\./, '')}`;
const localAI = l => /your (own )?(computer|server|device|machine)|in your browser/i.test(l.dataLocation || '') ? 1 : 0;
const accessType = l => l.cardRequired === 'no' && l.paidDeps && l.paidDeps.level === 'none' ? 'free'
  : l.paidDeps && l.paidDeps.level === 'optional' ? 'open-core' : l.cardRequired === 'unknown' ? 'not-confirmed' : 'freemium';

export function entryFor(l) {
  const repo = repoOf(l), os = !repo.startsWith('web:');
  const sources = [os ? `https://github.com/${repo}#readme` : l.website_url, `${SITE}/launch/${l.slug}/`];
  const facts = { freeTier: l.freeTier, cardRequired: l.cardRequired || 'unknown', dataLocation: l.dataLocation, setup: l.setup, catch: l.catch,
    paidDeps: l.paidDeps, task: firstSentence(l.tagline).replace(/[.!?]$/, ''), level: 'basic', accessType: accessType(l), sources, lastChecked: l.lastChecked };
  const description = firstSentence(l.description).length <= 140 ? firstSentence(l.description) : `${l.tagline.replace(/[.!?]$/, '')}.`;
  return { slug: l.slug, name: l.name, repo, description, category: l.category, badge: os ? 'os' : 'fsh', license: l.license || (os ? 'See repository' : 'Proprietary (free plan)'),
    localAI: localAI(l), facts, topics: guessTopics(l), website: l.website_url || null, week: l.launch_week };
}

const js = v => JSON.stringify(v);
const rowLine = e => `[${js(e.name)}, ${js(e.repo)}, ${js(e.description)}, ${js(e.category)}, ${js(e.badge)}, ${js(e.license)}, ${e.localAI}, 0,{${
  Object.entries(e.facts).filter(([, v]) => v != null).map(([k, v]) => `${k}:${js(v)}`).join(',')}}],`;

export function missing(launches, slugs, now = Date.now()) {
  return launches.filter(l => !l.sample && now >= launchClosesAt(l.launch_date) && !slugs.has(l.slug));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dry = process.argv.includes('--dry');
  const { TOOLS } = await import('../public/assets/tools.js');
  const launches = JSON.parse(readFileSync(join(root, 'data', 'launches.json'), 'utf8')).launches;
  const now = process.env.CLOSE_WEEK_NOW ? Date.parse(process.env.CLOSE_WEEK_NOW) : Date.now();   // for a trial run only
  const todo = missing(launches, new Set(TOOLS.map(t => t.slug)), now).map(entryFor).filter(e => slugOf(e.name) === e.slug || console.error(`${e.slug}: its name gives the slug ${slugOf(e.name)}; add it by hand`));
  if (!todo.length) { console.log('Nothing to add: every closed week is in the directory.'); process.exit(0); }
  let src = readFileSync(toolsPath, 'utf8');
  const stamp = `  // launched tools added ${new Date().toISOString().slice(0, 10)} by scripts/close-week.mjs (from their launch entries)`;
  const insertBefore = (marker, text, after = false) => {
    const i = src.indexOf(marker); if (i < 0) throw new Error(`marker not found: ${marker}`);
    const at = after ? i + marker.length : i; src = src.slice(0, at) + text + src.slice(at);
  };
  insertBefore('\n];\n', `\n${stamp.trim()}\n${todo.map(rowLine).join('\n')}`);
  insertBefore('export const TOPICS = {', `\n${stamp}\n  ${todo.map(e => `${js(e.slug)}: ${js(e.topics)}`).join(', ')},`, true);
  const sites = todo.filter(e => e.website);
  if (sites.length) insertBefore('export const WEBSITES = {', `\n${stamp}\n  ${sites.map(e => `${js(e.slug)}: ${js(e.website)}`).join(', ')},`, true);
  const facts = JSON.parse(readFileSync(factsPath, 'utf8'));
  for (const e of todo) facts.push({ repo: e.repo, name: e.name, ...e.facts, confidence: 'medium', category: e.category });
  if (!dry) {
    writeFileSync(toolsPath, src); writeFileSync(factsPath, JSON.stringify(facts, null, 2) + '\n');
    // the tests that pin the number of listed tools move with it, so a count change is always a deliberate one
    const before = TOOLS.length, after = before + todo.length;
    for (const f of COUNT_PINS) {
      const file = join(root, 'test', f), text = readFileSync(file, 'utf8');
      const next = text.replace(new RegExp(`(assert\\.equal\\((?:ROWS|rows|data|TOOLS)\\.length, )${before}\\);`, 'g'), `$1${after});`);
      if (next === text) console.error(`${f}: no pinned count of ${before} found`); else writeFileSync(file, next);
    }
  }
  console.log(`## ${todo.length} launched tools join /tools/\n\n| Tool | Week | Topics (first guess: check) | Task (from the tagline: check) |\n|---|---|---|---|\n${
    todo.map(e => `| [${e.name}](${SITE}/launch/${e.slug}/) | ${e.week} | ${e.topics.join(', ')} | ${e.facts.task} |`).join('\n')}`);
}
