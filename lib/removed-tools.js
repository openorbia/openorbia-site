// Tools taken off the list, and the listed tool each one's old page /tool/<slug>/ now sends visitors to (a permanent redirect),
// so links and search results that still point at a removed tool land on a similar tool that is listed. Each target was picked
// for doing the same job; the tests check that every target is listed and that no removed slug is listed again.

export const REMOVED_TOOLS = {
  // removed 2026-12-13 (#288): the GitHub repository is archived
  flowise: { name: 'Flowise', to: 'langflow' },
  pot: { name: 'Pot', to: 'argos-translate' },
  'open-deep-research': { name: 'Open Deep Research', to: 'gpt-researcher' },
  'ui-tars-desktop': { name: 'UI-TARS Desktop', to: 'open-interpreter' },
  tabby: { name: 'Tabby', to: 'twinny' },
  chainlit: { name: 'Chainlit', to: 'langflow' },
  // removed 2026-12-13 (#288): no update in over 6 months, Hugging Face model included
  'deepseek-v3-2': { name: 'DeepSeek V3.2', to: 'gpt-oss' },
  kokoro: { name: 'Kokoro', to: 'piper' },
  // removed 2026-12-30 (#487): the GitHub repository is archived; its README names LocalAI as the successor
  localagi: { name: 'LocalAGI', to: 'localai' },
};

// A 301 to the replacement's page, or null when the slug is not a removed tool
export function removedToolRedirect(slug) {
  const r = Object.prototype.hasOwnProperty.call(REMOVED_TOOLS, slug) ? REMOVED_TOOLS[slug] : null;
  return r ? new Response(null, { status: 301, headers: { location: `/tool/${r.to}/`, 'cache-control': 'public, max-age=86400' } }) : null;
}
