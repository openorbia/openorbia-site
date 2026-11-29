// RAM needs that a tool's own docs state, for /will-it-run/ (lib/will-it-run.js). Only what the official page says, quoted, with the
// URL and the date it was checked: a number the docs don't give stays null, and a tool whose docs give none is not listed here at all
// ("Not stated in the docs" on the page). Ollama is deliberately missing: its README and docs pages state no RAM need (checked
// 2026-11-28). Re-check a row before changing it.

export const RAM_CHECKED = '2026-11-28';

// slug, minGB (docs say "minimum" / "needs"), recommendedGB (docs say "recommended"), quote (exact), source (exact page)
export const RAM_NEEDS = [
  { slug: 'jan', minGB: 8, recommendedGB: 16, quote: 'Memory: 8GB minimum (16GB recommended)', source: 'https://docs.jan.ai/desktop/install/windows', note: 'From the Windows install page.' },
  { slug: 'anythingllm', minGB: null, recommendedGB: 16, quote: 'RAM | 16GB (in the column "Recommended Value")', source: 'https://docs.anythingllm.com/installation-desktop/system-requirements', note: 'AnythingLLM Desktop.' },
  { slug: 'ragflow', minGB: null, recommendedGB: 16, quote: 'Recommended starting configuration: 4 CPU cores, 16 GB RAM, and 50 GB of available disk space.', source: 'https://github.com/infiniflow/ragflow#readme', note: 'Local models can need more.' },
  { slug: 'aisoc', minGB: 8, recommendedGB: null, quote: 'Needs Docker Compose v2 with 8 GB memory and 20 GB free disk in the Docker VM', source: 'https://github.com/beenuar/AiSOC#readme', note: 'Memory for the Docker VM.' },
];

// The verdict for a computer with `ram` GB, from the stated numbers only. Never "too heavy" without a stated minimum.
// -> { level: 'ok' | 'slow' | 'no', text }
export function ramVerdict(need, ram) {
  const { minGB: min, recommendedGB: rec } = need;
  if (min && ram < min) return { level: 'no', text: `Below the ${min} GB minimum the docs give` };
  if (rec && ram >= rec) return { level: 'ok', text: `Meets the ${rec} GB the docs recommend` };
  if (rec && min) return { level: 'slow', text: `Above the ${min} GB minimum, below the ${rec} GB recommended` };
  if (rec) return { level: 'slow', text: `Below the ${rec} GB the docs recommend (they give no minimum)` };
  return { level: 'ok', text: `Meets the ${min} GB the docs give` };
}
