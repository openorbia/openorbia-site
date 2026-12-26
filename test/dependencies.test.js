// AI Dependency Map (lib/dependencies.js): only relationships a tool's checked paid-service fact states
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS } from '../public/assets/tools.js';
import { needsPaidService } from '../public/assets/facts.js';
import { dependencyMap, dependencySummary, renderDependencies, dependenciesData } from '../lib/dependencies.js';
import { PROVIDERS } from '../lib/pricing-links.js';
import { sitemapXml } from '../lib/seo.js';

test('every link is stated by the tool\'s own paid-service fact, with the right level', () => {
  for (const p of dependencyMap()) {
    const prov = PROVIDERS.find(x => x.name === p.name);
    for (const t of p.required) { assert.ok(prov.match.test(t.facts.paidDeps.what), `${p.name} ${t.slug}`); assert.equal(t.facts.paidDeps.level, 'required'); }
    for (const t of p.optional) { assert.ok(prov.match.test(t.facts.paidDeps.what)); assert.equal(t.facts.paidDeps.level, 'optional'); }
  }
});

test('the summary uses the same counts as the rest of the site', () => {
  const s = dependencySummary();
  assert.equal(s.tools, TOOLS.length);
  assert.equal(s.required, TOOLS.filter(t => needsPaidService(t.facts)).length);
  assert.equal(s.required + s.optional + s.none, s.tools);
});

test('the page quotes the evidence, says what it doesn\'t do, and has JSON and a sitemap entry', () => {
  const html = renderDependencies();
  const p = dependencyMap()[0];
  assert.ok(html.includes(p.name));
  assert.ok(html.includes("We don't read code or guess") || html.includes('We don&#39;t read code or guess'));
  const d = dependenciesData();
  assert.ok(d.providers.every(x => x.required.concat(x.optional).every(t => typeof t.evidence === 'string' && t.evidence)));
  assert.ok(sitemapXml().includes('<loc>https://www.openorbia.com/dependencies/</loc>'));
});
