// The "Get it" action for a tool, from how it is set up (the tool's own Setup fact) and where its link leads (its verified website, or
// else its GitHub repo). One module for both places that show it: the /compare/ table (compare-picker.js, in the browser) and the
// "Before you launch" strip on tool pages (lib/tool-pages.js, on the server). The link is the tool's real address with data-tool, so the
// existing click count (click-beacon.js: a count per tool per day, nothing else) applies. Nothing is added to the address.
import { toolHref } from './tools.js?v=eefa86059d';

export function launchAction(tool) {
  const setup = (tool.facts && tool.facts.setup) || '';
  const site = !!tool.website;
  let label;
  if (site) label = setup === 'Browser, ready to use' ? 'Open in your browser' : setup === 'Desktop app' ? 'Get the app' : 'Visit website';
  else label = setup === 'Desktop app' ? 'Get the app on GitHub' : setup === 'Install & self-host' ? 'Setup on GitHub' : 'View on GitHub';
  return { label: `${label} ↗`, href: toolHref(tool), setup };
}
