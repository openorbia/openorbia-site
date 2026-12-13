// Free-plan change alerts (2026-12-01): one tool's own changes as an Atom feed at /feeds/changes-<slug>.xml. Every change to its
// checked Free facts (free tier, card, paid service, license, setup, data, the catch) is its own entry with its own id, so any feed
// reader shows each new change as new. The history is the Free AI Index's (lib/tool-record.js), so nothing here is typed in.

import { esc } from './html.js';
import { toolBySlug } from '../public/assets/tools.js';
import { toolHistory } from './tool-record.js';
import { TOOLS } from '../public/assets/tools.js';

const SITE = 'https://www.openorbia.com';
const EPOCH = '2026-10-30T00:00:00Z';   // the first version of the Free AI Index
export const CHANGES_FILE = /^changes-([a-z0-9-]+)\.xml$/;
export const changesFeedPath = tool => `/feeds/changes-${tool.slug}.xml`;

export function changesFeed(tool, history = toolHistory(tool.slug)) {
  const self = SITE + changesFeedPath(tool), page = `${SITE}/tool/${tool.slug}/`;
  const items = history.map(h => ({ id: `${page}#change-${h.date}-${h.field || h.kind}`, title: `${tool.name}: ${h.text}`, date: `${h.date}T00:00:00Z` }));
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${esc(`Changes to ${tool.name} on OpenOrbia`)}</title>
  <subtitle>Every change to this tool's checked Free facts, as listed on OpenOrbia: free tier, card, paid service, license, setup, data and the catch.</subtitle>
  <id>${esc(self)}</id>
  <link rel="self" type="application/atom+xml" href="${esc(self)}"/>
  <link rel="alternate" type="text/html" href="${esc(page)}"/>
  <updated>${items[0]?.date || EPOCH}</updated>
  <author><name>OpenOrbia</name><uri>${SITE}/</uri></author>
${items.map(i => `  <entry>
    <title>${esc(i.title)}</title>
    <id>${esc(i.id)}</id>
    <link rel="alternate" type="text/html" href="${esc(page)}"/>
    <updated>${i.date}</updated>
    <summary>${esc(i.title)}</summary>
  </entry>`).join('\n')}
</feed>
`;
}

// /feeds/changes.xml: every tool's changes together, newest first (the last 100), from the same history as the per-tool feeds
export const ALL_CHANGES_FILE = 'changes.xml';
export function allChangesFeed(tools = TOOLS, historyOf = toolHistory) {
  const self = SITE + '/feeds/' + ALL_CHANGES_FILE, page = SITE + '/free-ai-index/changes/';
  const items = tools.flatMap(t => historyOf(t.slug).map(h => ({ id: `${SITE}/tool/${t.slug}/#change-${h.date}-${h.field || h.kind}`, url: `${SITE}/tool/${t.slug}/`, title: `${t.name}: ${h.text}`, date: `${h.date}T00:00:00Z` })))
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)).slice(0, 100);
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Changes to free AI tools on OpenOrbia</title>
  <subtitle>The latest changes to any tool's checked Free facts: free tier, card, paid service, license, setup, data and the catch.</subtitle>
  <id>${esc(self)}</id>
  <link rel="self" type="application/atom+xml" href="${esc(self)}"/>
  <link rel="alternate" type="text/html" href="${esc(page)}"/>
  <updated>${items[0]?.date || EPOCH}</updated>
  <author><name>OpenOrbia</name><uri>${SITE}/</uri></author>
${items.map(i => `  <entry>
    <title>${esc(i.title)}</title>
    <id>${esc(i.id)}</id>
    <link rel="alternate" type="text/html" href="${esc(i.url)}"/>
    <updated>${i.date}</updated>
    <summary>${esc(i.title)}</summary>
  </entry>`).join('\n')}
</feed>
`;
}

// -> a Response for /feeds/changes-<slug>.xml, or null when the file name is not a changes feed
export function changesResponse(file) {
  if (file === ALL_CHANGES_FILE) return new Response(allChangesFeed(), { status: 200, headers: { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'public, max-age=900' } });
  const m = CHANGES_FILE.exec(String(file ?? ''));
  if (!m) return null;
  const tool = toolBySlug(m[1]);
  if (!tool) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  return new Response(changesFeed(tool), { status: 200, headers: { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'public, max-age=900' } });
}
