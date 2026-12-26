// /dependencies/: the AI Dependency Map (founder's request, 2026-12-26). Which AI providers the listed tools depend on: for each
// provider, the tools that need it (a paid service is required) and the tools that can use it as an option. Built only from each
// tool's checked paid-service fact (facts.paidDeps.what), matched to the providers in lib/pricing-links.js, and each row quotes that
// fact as the evidence. A relationship the docs don't state is never drawn: tools whose paid-service text names no known provider are
// counted as "another paid service", by name of the fact, not guessed. JSON at /api/dependencies.json.

import { esc, number } from './html.js';
import { layout } from './layout.js';
import { TOOLS } from '../public/assets/tools.js';
import { PROVIDERS, pricedProviders } from './pricing-links.js';
import HISTORY from '../data/free-ai-index.json' with { type: 'json' };
const DATA_VERSION = HISTORY.entries[HISTORY.entries.length - 1].date;

export const DEPS_PATH = '/dependencies/';
export const DEPS_JSON = '/api/dependencies.json';
const listed = () => TOOLS;

// -> [{ name, url, required: [tool], optional: [tool] }], providers with at least one tool, most tools first
export function dependencyMap(tools = listed()) {
  return PROVIDERS.map(p => {
    const uses = tools.filter(t => pricedProviders(t).includes(p));
    return { name: p.name, url: p.url, required: uses.filter(t => t.facts.paidDeps.level === 'required'), optional: uses.filter(t => t.facts.paidDeps.level === 'optional') };
  }).filter(p => p.required.length + p.optional.length).sort((a, b) => (b.required.length + b.optional.length) - (a.required.length + a.optional.length) || a.name.localeCompare(b.name));
}

export function dependencySummary(tools = listed()) {
  const level = t => t.facts.paidDeps?.level || 'none';
  const required = tools.filter(t => level(t) === 'required'), optional = tools.filter(t => level(t) === 'optional');
  return {
    tools: tools.length, required: required.length, optional: optional.length, none: tools.filter(t => level(t) === 'none').length,
    requiredUnnamed: required.filter(t => !pricedProviders(t).length).length,
    multi: tools.filter(t => pricedProviders(t).length > 1).length,
  };
}

const quote = t => esc(t.facts.paidDeps.what || '');
const rows = list => list.map(t => `<tr><td><a href="/tool/${esc(t.slug)}/">${esc(t.name)}</a></td><td class="tool-note">“${quote(t)}”</td></tr>`).join('');

export function renderDependencies() {
  const map = dependencyMap(), s = dependencySummary();
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>AI Dependency Map · list of ${esc(DATA_VERSION)}</span>
  <h1>The AI <em>Dependency Map</em></h1>
  <p>Many "free" AI tools run on someone else's AI. Here is which providers the ${s.tools} tools we check depend on, going only by what each tool's docs say, with the words as evidence.</p>
</section>
<section class="about" aria-labelledby="dp-sum-h">
  <h2 id="dp-sum-h">In short</h2>
  <ul>
    <li><b>${s.none}</b> need no paid service at all · <b>${s.optional}</b> can use one as an option · <b>${s.required}</b> need one to be useful</li>
    <li>${s.multi} tools name more than one provider. ${s.requiredUnnamed ? `${s.requiredUnnamed} of the tools that need a paid service name one that isn't on the provider list below; they are on their tool pages.` : ''}</li>
  </ul>
  <div class="dir-table-wrap"><table class="dir-table"><thead><tr><th scope="col">Provider</th><th scope="col">Needed by</th><th scope="col">Optional for</th></tr></thead>
  <tbody>${map.map(p => `<tr><td><a href="#dp-${esc(p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}">${esc(p.name)}</a></td><td>${p.required.length}</td><td>${p.optional.length}</td></tr>`).join('')}</tbody></table></div>
</section>
${map.map(p => `<section class="about" id="dp-${esc(p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}" aria-labelledby="dp-${esc(p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}-h">
  <h2 id="dp-${esc(p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}-h">${esc(p.name)}</h2>
  <p class="tool-note"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)} pricing ↗</a></p>
  ${p.required.length ? `<h3>Needed by ${p.required.length}</h3><div class="dir-table-wrap"><table class="dir-table"><thead><tr><th scope="col">Tool</th><th scope="col">What its docs say</th></tr></thead><tbody>${rows(p.required)}</tbody></table></div>` : ''}
  ${p.optional.length ? `<details><summary>Optional for ${p.optional.length}</summary><div class="dir-table-wrap"><table class="dir-table"><thead><tr><th scope="col">Tool</th><th scope="col">What its docs say</th></tr></thead><tbody>${rows(p.optional)}</tbody></table></div></details>` : ''}
</section>`).join('\n')}
<section class="about cat-more" aria-labelledby="dp-how-h">
  <h2 id="dp-how-h">How the map is made</h2>
  <p>Each tool's paid-service fact is checked against its official docs, like every fact on OpenOrbia. A tool is linked to a provider only when that fact names it. We don't read code or guess which model a tool uses behind the scenes, so a tool that never says can't appear here. Data: <a href="${DEPS_JSON}">JSON</a> (CC BY 4.0). Need a tool that needs none of this? See <a href="/collection/no-paid-api/">tools that need no paid API key</a>.</p>
</section>`;
  return layout({
    title: 'AI Dependency Map: which AI providers free tools rely on | OpenOrbia',
    description: `Which AI providers ${s.tools} free AI tools depend on, from each tool's docs: ${s.required} need a paid service, ${s.optional} can use one, ${s.none} need none.`,
    path: DEPS_PATH,
    body,
  });
}

export const dependenciesData = () => ({
  about: `OpenOrbia AI Dependency Map, list version ${DATA_VERSION}. A tool is linked to a provider only when its checked paid-service fact names it. CC BY 4.0, credit OpenOrbia with a link.`,
  version: DATA_VERSION, summary: dependencySummary(),
  providers: dependencyMap().map(p => ({ name: p.name, pricing: p.url, required: p.required.map(t => ({ slug: t.slug, name: t.name, evidence: t.facts.paidDeps.what })), optional: p.optional.map(t => ({ slug: t.slug, name: t.name, evidence: t.facts.paidDeps.what })) })),
});

export const dependenciesResponse = () => new Response(renderDependencies(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
export const dependenciesJsonResponse = () => new Response(JSON.stringify(dependenciesData(), null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' } });
