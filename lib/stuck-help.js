// "Stuck?" help on every tool page: a card under the setup steps (or at the end of the page when a tool has none) that opens
// /request/ with the tool, and the step the visitor is on, already filled in. A person reads every question and writes back by email;
// there is no chatbot, so every answer is checked against the tool's own docs like the rest of the site.
//
//   stuckCard(tool, steps)   the card; steps = how many setup steps the tool page shows (0 when none)
//   stuckPrefill(url)        what /request/ fills in from ?tool=<slug>&step=<n>: only a listed tool and a step it has, never free text
//
// The card is CSS only (public/assets/launch.css, .stuck): a small planet with an orbit, and a card that tilts toward you on hover.
// public/assets/first-result.js points the link at the first step not yet ticked. With motion turned down, nothing moves.

import { esc } from './html.js';
import { toolBySlug } from '../public/assets/tools.js';
import { COMMUNITY, COMMUNITY_OPEN } from './footer.js';

export const stuckHref = (slug, step = 0) => `/request/?tool=${encodeURIComponent(slug)}${step ? `&step=${step}` : ''}#form`;

export function stuckCard(tool, steps = 0) {
  const name = esc(tool.name);
  return `<aside class="stuck" aria-labelledby="stuck-h">
      <div class="stuck-orb" aria-hidden="true"><i class="stuck-glow"></i><i class="stuck-planet"></i><i class="stuck-ring"></i><i class="stuck-moon"></i></div>
      <div class="stuck-body">
        <p class="stuck-kicker">Need a hand?</p>
        <h2 id="stuck-h">Stuck ${steps ? 'on a step' : `setting up ${name}`}?</h2>
        <p>Tell us where you got stuck${steps ? ` with ${name}` : ''}. A person reads every question and writes back by email, with an answer checked against ${name}’s official docs.</p>
        <a class="btn pri stuck-btn" href="${stuckHref(tool.slug)}"${steps ? ` data-stuck-link data-stuck-steps="${steps}"` : ''}>I’m stuck: ask for help <span aria-hidden="true">→</span></a>
        <p class="stuck-fine">Free. No chatbot: a real reply.${COMMUNITY_OPEN ? ` Or <a href="${COMMUNITY.qa}">ask in Community Q&amp;A</a>, where posts are public.` : ''}</p>
      </div>
    </aside>`;
}

// -> { tool, step, stepText } or null. Anything that isn't a listed tool, or a step that tool has, is ignored.
export function stuckPrefill(url) {
  let params;
  try { params = new URL(url, 'https://www.openorbia.com').searchParams; } catch { return null; }
  const slug = params.get('tool') || '';
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const tool = toolBySlug(slug);
  if (!tool) return null;
  const steps = (tool.facts && tool.facts.firstResult && tool.facts.firstResult.steps) || [];
  const n = Number(params.get('step'));
  const step = Number.isInteger(n) && n >= 1 && n <= steps.length ? n : 0;
  const stepText = step ? String(steps[step - 1]).replace(/`/g, '').replace(/\s+/g, ' ').trim() : '';
  return { tool, step, stepText };
}

// The words put in the "What do you want to do?" box (300 characters at most): the step is quoted short, so the visitor has room to
// say what went wrong
export function stuckTask({ tool, step, stepText }) {
  const quote = stepText.length > 80 ? `${stepText.slice(0, 79).trimEnd()}…` : stepText;
  return `${step ? `I'm stuck with ${tool.name}, step ${step} ("${quote}").` : `I'm stuck setting up ${tool.name}.`} What happened: `;
}
