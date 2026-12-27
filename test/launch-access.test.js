// Stage 2: the "Get it" action (public/assets/launch-action.js) and the "Before you launch" strip (lib/tool-pages.js)
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { TOOLS, WEBSITES, toolHref } from '../public/assets/tools.js';
import { launchAction } from '../public/assets/launch-action.js';
import { accessLabel } from '../public/assets/facts.js';
import { renderTool, beforeYouLaunch } from '../lib/tool-pages.js';
import { compareRows } from '../public/assets/compare-rows.js';

test('every recorded website is https, belongs to a real tool, and is never a placeholder', () => {
  for (const [slug, url] of Object.entries(WEBSITES)) {
    assert.ok(TOOLS.some(t => t.slug === slug), slug);
    assert.match(url, /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/, slug);
    assert.ok(!/utm_|ref=|affiliate|aff=/i.test(url), `${slug}: no tracking or affiliate parameters`);
  }
});

test('the Get it action is the tool\'s real link, labelled by where it leads and how the tool is set up', () => {
  for (const t of TOOLS) {
    const a = launchAction(t);
    assert.equal(a.href, toolHref(t), t.slug);
    assert.match(a.href, /^https:\/\//, t.slug);
    assert.ok(a.label.endsWith('↗'), t.slug);
    if (!t.website) assert.ok(/GitHub/.test(a.label), `${t.slug}: a repo link says GitHub`);
    else assert.ok(!/GitHub/.test(a.label), `${t.slug}: a website link does not say GitHub`);
  }
  const by = slug => launchAction(TOOLS.find(t => t.slug === slug));
  assert.equal(by('reactive-resume').label, 'Open in your browser ↗');
  assert.equal(by('jan').label, 'Get the app ↗');
  assert.equal(by('activepieces').label, 'Visit website ↗');
  assert.equal(by('soc-range').label, 'Setup on GitHub ↗');
  assert.equal(by('krita-ai-diffusion').label, 'Get the app on GitHub ↗');
});

test('every tool page has a Quick facts strip from its own facts and a compare link', () => {
  for (const t of TOOLS) {
    const html = renderTool(t);
    assert.ok(html.includes('id="bl-h">Quick facts<'), t.slug);
    const strip = beforeYouLaunch(t);
    for (const k of ['Plans', 'Card required', 'Your data', 'Setup'])   // Access and Docs checked are the badges at the top (2026-12-27) assert.ok(strip.includes(`<dt>${k}</dt>`), `${t.slug}: ${k}`);
    assert.ok(strip.includes(`href="/compare/?tools=${t.slug}"`), t.slug);
    assert.ok(html.includes(`data-tool="${t.slug}"`), `${t.slug}: the tool page's own link is counted`);
    assert.ok(!/utm_|affiliate/i.test(strip), t.slug);
  }
  assert.ok(beforeYouLaunch(TOOLS.find(t => t.slug === 'jan')).includes('8 GB minimum, 16 GB recommended'), 'the RAM need the docs state');
  assert.ok(!beforeYouLaunch(TOOLS.find(t => t.slug === 'ollama')).includes('Memory (RAM)'), 'no RAM row where the docs give none');
});

test('the Access row is first in every comparison and says Not confirmed when there is nothing to base it on', () => {
  for (const t of TOOLS) {
    const [label, value] = compareRows(t)[0];
    assert.equal(label, 'Access');
    assert.equal(value, accessLabel(t.facts) || 'Not confirmed');
  }
  assert.equal(compareRows({ facts: {}, license: 'MIT', localAI: 0 })[0][1], 'Not confirmed');
});

test('every name the compare picker uses is imported (the browser script is not run by these tests)', () => {
  const js = readFileSync(new URL('../public/assets/compare-picker.js', import.meta.url), 'utf8');
  for (const name of ['toolBySlug', 'compareRows', 'formatChecked', 'launchAction']) {
    assert.ok(new RegExp(String.raw`import \{[^}]*\b` + name + String.raw`\b[^}]*\} from`).test(js), `${name} is imported`);
  }
});
