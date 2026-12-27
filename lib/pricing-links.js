// "Where the paid parts are priced": on a tool page, each paid service its checked facts name (facts.paidDeps.what, e.g. "your own
// OpenAI/Anthropic key") links to that provider's own official pricing page. OpenOrbia never estimates a monthly cost: what you pay
// depends on how much you use the service, so the page says so and links the provider's own prices instead.
//
// Every URL was checked on PRICING_CHECKED as the provider's own pricing page (the project's researcher, official pages only). Groq has
// no dedicated pricing page, so its link is its docs models page, which lists the prices. Re-check a URL before changing it.

import { esc } from './html.js';
import { formatChecked } from '../public/assets/facts.js';

export const PRICING_CHECKED = '2026-11-28';

// name, link text when it isn't "<name> pricing", official URL, what in paidDeps.what names it
export const PROVIDERS = [
  { name: 'OpenAI API', url: 'https://developers.openai.com/api/docs/pricing', match: /\bOpenAI\b/ },
  { name: 'Anthropic Claude API', url: 'https://platform.claude.com/docs/en/about-claude/pricing', match: /\bAnthropic\b|\bClaude\b(?! Code)(?! Pro| Max| Team)/ },
  { name: 'Claude plans', url: 'https://claude.com/pricing', match: /\bClaude (?:Pro|Max|Team)\b/ },
  { name: 'Google Gemini API', url: 'https://aistudio.google.com/docs/pricing', match: /\bGemini\b/ },
  { name: 'Groq', label: 'Groq models and prices', url: 'https://console.groq.com/docs/models', match: /\bGroq\b/ },
  { name: 'DeepSeek API', url: 'https://api-docs.deepseek.com/quick_start/pricing', match: /\bDeepSeek\b/ },
  { name: 'OpenRouter', url: 'https://openrouter.ai/pricing', match: /\bOpenRouter\b/ },
  { name: 'xAI Grok API', url: 'https://docs.x.ai/docs/models', match: /\bxAI\b/ },
  { name: 'Azure OpenAI', url: 'https://azure.microsoft.com/en-us/pricing/details/cognitive-services/openai-service/', match: /\bAzure\b/ },
  { name: 'Airtable', url: 'https://www.airtable.com/pricing', match: /\bAirtable\b/ },
];

// The providers a tool's paid-dependency text names, in PROVIDERS order; none when the tool needs no paid service
export function pricedProviders(tool) {
  const p = tool && tool.facts && tool.facts.paidDeps;
  if (!p || p.level === 'none' || typeof p.what !== 'string') return [];
  return PROVIDERS.filter(x => x.match.test(p.what));
}

export function renderPricingLinks(tool) {
  const list = pricedProviders(tool);
  if (!list.length) return '';
  const required = tool.facts.paidDeps.level === 'required';
  return `<section class="about pricing-links" aria-labelledby="pricing-h"><h2 id="pricing-h">Where the paid parts are priced</h2>
  <p>${required ? 'This tool needs a paid service' : 'Paying is optional'}: ${esc(tool.facts.paidDeps.what)}. We don't estimate a monthly cost, because it depends on how much you use it. Here are the providers' own pricing pages:</p>
  <ul>${list.map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label || `${x.name} pricing`)} ↗</a></li>`).join('')}</ul>
  <p class="tool-note">Links checked ${esc(formatChecked(PRICING_CHECKED))} as each provider's own page. Prices change; the provider's page is the one to trust.</p>
  <p class="tool-note">Which other tools depend on the same providers: <a href="/dependencies/">the AI Dependency Map</a>.</p>
</section>`;
}
