// PR 9: the data freshness sprint of Nov 14, 2026. Every listed tool was re-checked that day (license and last activity on GitHub,
// facts against the README and the official pages), confidence is "high" only where at least two official sources agree, and the
// three catches that had gone stale say what the docs say now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOOLS } from '../public/assets/tools.js';
import { renderToolsPage } from '../lib/tools-page.js';
import { formatChecked } from '../public/assets/facts.js';

const data = JSON.parse(readFileSync(new URL('../data/free-facts.json', import.meta.url), 'utf8'));
const RECHECKED = '2026-11-14';
const by = repo => data.find(e => e.repo === repo);

// the Launch List's "checked <Month Year>" note retired with the page (2026-12-02); each /tools/ card shows its own check date
test('every card on /tools/ shows the day its docs were checked, from the data', () => {
  const html = renderToolsPage();
  // shown as "Docs checked 9 days ago"; the exact day stays in the <time> element and in the screen-reader text
  for (const t of TOOLS) {
    const card = html.split(`<a href="/tool/${t.slug}/">`)[1].split('</li>')[0];
    assert.ok(card.includes(`Docs checked <time datetime="${t.facts.lastChecked}" title="${formatChecked(t.facts.lastChecked)}">`), t.slug);
    assert.ok(card.includes(`<span class="sr-only"> (${formatChecked(t.facts.lastChecked)})</span>`), t.slug);
  }
});

test('every row was checked on or after the Nov 14 re-check, in the data file and on the list', () => {
  assert.equal(data.length, 354);   // Twenty removed (#30); 3 tools added 2026-11-19, checked that day; ComfyUI, InvokeAI, Krita AI Diffusion and Buzz added 2026-11-29; 7 Week 2 launches (HOL Guard, Orkas, Akii SEO, Resume Claim Guard, LastBrowser, Chime Scheduler, ALR) added 2026-12-01; UVs Background Remover, Riffwise, Excellent for Mac (closed source, "web:" ids) added 2026-12-01; 13 Launch Week 3 tools added 2026-12-01; 5 security tools (Giskard, Presidio, Inspect AI, Granite Guardian, Adversarial Robustness Toolbox) added 2026-12-13; 25 candidate tools (batch 2) added 2026-12-13; 50 candidate tools (batch 3) added 2026-12-13; 50 candidate tools (batch 4) added 2026-12-13; 40 candidate tools (batch 5) added 2026-12-13; 48 website-only tools (batch 6) added 2026-12-13; 32 website-only tools (batch 7) added 2026-12-13; 3 website-only tools (batch 8) added 2026-12-13; Agenterm and Selvedge (maker submissions #95, #66) added 2026-12-13; 8 removed 2026-12-13 (6 archived repos: Flowise, Pot, Open Deep Research, UI-TARS Desktop, Tabby, Chainlit; DeepSeek V3.2 and Kokoro not updated in 6 months, models included); Kaeso and OSTUM Desktop (maker submissions #27, #65) added 2026-12-13; 21 launched tools (RefineCV from Week 2, 20 from Week 4) added 2026-12-21; Pepys Transcribe (maker submission) added 2026-12-26
  for (const e of data) assert.ok(e.lastChecked >= RECHECKED, e.name);
  for (const t of TOOLS) assert.ok(t.facts.lastChecked >= RECHECKED, t.name);
  for (const t of TOOLS) assert.equal(t.facts.lastChecked, data.find(e => e.repo === t.repo).lastChecked, `${t.name}: same date in both`);
});

test('confidence is high only where at least two official sources back it', () => {
  for (const e of data) {
    assert.ok(['high', 'medium'].includes(e.confidence), e.name);
    if (e.confidence === 'high') assert.ok(e.sources.length >= 2, `${e.name}: high on ${e.sources.length} source`);
  }
  // raised: two official sources agree; lowered: only the README states the setup and AI needs
  for (const repo of ['n8n-io/n8n', 'activepieces/activepieces', 'langgenius/dify', 'gitroomhq/postiz-app', 'TracecatHQ/tracecat', 'Zackriya-Solutions/meetily', 'LibreChat-AI/LibreChat', 'janhq/jan'])
    assert.equal(by(repo).confidence, 'high', repo);
  for (const repo of ['NVIDIA/garak', 'ItzCrazyKns/Vane']) assert.equal(by(repo).confidence, 'medium', repo);
});

test('the stale catches follow the docs: Meetily ships Linux installers, Inbox Zero needs Google OAuth, career-ops drops "32B+"', () => {
  const meetily = by('Zackriya-Solutions/meetily');
  assert.ok(!/no linux installer/i.test(meetily.catch));
  assert.ok(meetily.catch.startsWith('Speaker identification, integrations and advanced exports are in paid PRO'));
  assert.deepEqual(meetily.sources, ['https://github.com/Zackriya-Solutions/meetily#readme', 'https://meetily.ai/pricing', 'https://github.com/Zackriya-Solutions/meetily/releases/tag/v0.5.0']);
  const inbox = by('elie222/inbox-zero');
  assert.ok(inbox.catch.startsWith('Self-hosting needs your own Google OAuth app (Microsoft is optional)'));
  assert.deepEqual(inbox.sources, ['https://github.com/elie222/inbox-zero#readme', 'https://docs.getinboxzero.com/hosting/environment-variables', 'https://www.getinboxzero.com/pricing']);   // pricing page added 2026-12-02 for accessType
  assert.ok(!/32B/.test(by('career-ops-hq/career-ops').catch));
  // and the Launch List rows carry the same text
  for (const repo of ['Zackriya-Solutions/meetily', 'elie222/inbox-zero', 'career-ops-hq/career-ops'])
    assert.equal(TOOLS.find(t => t.repo === repo).facts.catch, by(repo).catch, repo);
});
