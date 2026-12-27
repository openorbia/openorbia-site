// /developers/: the read-only JSON API of the Launch List (lib/tools-api.js). Short on purpose: one endpoint, its fields, the rules.

import { esc } from './html.js';
import { layout } from './layout.js';
import { API_PATH, API_VERSION, apiTool } from './tools-api.js';
import { TOOLS, FOR_OPTIONS } from '../public/assets/tools.js';
import { MCP_PATH, TOOL_DEFS, SERVER_INFO } from './mcp.js';
import { hubCards } from './guides.js';

// Everything OpenOrbia offers developers and makers' sites, in one place (2026-12-02: /developers/ is the hub for them)
export const DEV_PAGES = [
  { href: '#api', title: 'The JSON API', text: 'Every tool and its checked facts as one JSON file. No key.' },
  { href: '#mcp', title: 'MCP server', text: 'Let AI assistants look up the facts directly.' },
  { href: '/feeds/', title: 'Atom and JSON feeds', text: 'New launches and listing changes, for any feed reader.' },
  { href: '/llms.txt', title: 'llms.txt', text: 'The site in plain text, for AI models to read.' },
  { href: '/embed/', title: 'Embed on your blog', text: 'A small widget of free AI tools to show on your blog.' },
  { href: '/tools/utm-builder/', title: 'UTM link builder', text: 'Tag links so your analytics shows which post or launch sent each visitor.' },
];

const SITE = 'https://www.openorbia.com';

const FIELDS = [
  ['slug, name, description', 'The tool, as on its page.'],
  ['audience, audience_name', 'The tool\'s one main category: biz (Small businesses), job (Job seekers) or sec (Security teams).'],
  ['audiences', `Every audience the tool is listed under on /tools/, its main category included: ${Object.entries(FOR_OPTIONS).map(([k, v]) => `${k} (${v})`).join(', ')}. The same keys as /tools/?for=.`],
  ['license, works_with_local_ai', 'The license, and whether it works with a local AI model.'],
  ['built_by_openorbia_founder', 'True for a tool OpenOrbia\'s founder built. Labeled the same way on the site.'],
  ['url, website, github', 'The OpenOrbia tool page and the tool\'s own links.'],
  ['facts.free_tier, facts.catch', 'What is free, and the catch, in the words the tool page uses.'],
  ['facts.card_required', '"yes", "no" or "not_confirmed" (the docs do not say).'],
  ['facts.account_required', 'Whether the free version needs an account: "yes", "no" or "not_confirmed" (the docs do not say).'],
  ['facts.your_data, facts.setup', 'Where your data goes, and how you run it.'],
  ['facts.paid_dependencies', 'Paid services it needs or can use: level and what.'],
  ['facts.last_checked', 'The date the facts were last checked against the docs (YYYY-MM-DD).'],
  ['facts.hands_on_tested', 'Only when OpenOrbia ran the tool itself: who and when. Otherwise null.'],
  ['facts.sources', 'The official pages every fact comes from.'],
  ['openssf_scorecard', 'For open-source tools that OpenSSF scans: the OpenSSF Scorecard score (0 to 10), the scan date and a link. An independent, automated score of how the project is maintained, not a security audit and not our check. Otherwise null.'],
];

export function renderDevelopers() {
  const sample = JSON.stringify(apiTool(TOOLS.find(t => t.slug === 'ollama') || TOOLS[0]), null, 2);
  const body = `<section class="lboard-hero cat-hero">
  <span class="badge"><i></i>Free · read-only · JSON</span>
  <h1>The OpenOrbia tools <em>API</em></h1>
  <p>Every tool listed on OpenOrbia, with its checked facts, as one JSON file. Free, no key, no sign-up. Use it in scripts, apps or AI agents.</p>
</section>
<section class="about" aria-labelledby="dev-h">
  <h2 id="dev-h">Everything for developers</h2>
  ${hubCards(DEV_PAGES, 'For developers')}
</section>
<section class="about" id="api" aria-labelledby="ep-h">
  <h2 id="ep-h">The endpoint</h2>
  <p><code>GET <a href="${API_PATH}">${esc(SITE + API_PATH)}</a></code></p>
  <p>It returns <code>{ version, source, docs, note, count, tools: [...] }</code> with all ${TOOLS.length} tools. It is version ${API_VERSION}: we add fields without notice, but rename or remove one only in a new version. Any site may read it (CORS is open), and it is cached for an hour.</p>
</section>
<section class="about" aria-labelledby="qs-h">
  <h2 id="qs-h">Quickstart</h2>
  <p>curl, then the same in JavaScript and Python. Each prints the names of tools that need no card.</p>
  <pre class="api-sample" tabindex="0" aria-label="curl"><code>${esc(`curl -s ${SITE}${API_PATH}`)}</code></pre>
  <pre class="api-sample" tabindex="0" aria-label="JavaScript"><code>${esc(`const res = await fetch("${SITE}${API_PATH}");
const { tools } = await res.json();
console.log(tools.filter(t => t.facts.card_required === "no").map(t => t.name));`)}</code></pre>
  <pre class="api-sample" tabindex="0" aria-label="Python"><code>${esc(`import requests
tools = requests.get("${SITE}${API_PATH}", timeout=30).json()["tools"]
print([t["name"] for t in tools if t["facts"]["card_required"] == "no"])`)}</code></pre>
</section>
<section class="about" aria-labelledby="fields-h">
  <h2 id="fields-h">Fields</h2>
  <dl class="facts">${FIELDS.map(([k, v]) => `<div><dt><code>${esc(k)}</code></dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
</section>
<section class="about" aria-labelledby="sample-h">
  <h2 id="sample-h">One tool, as the API returns it</h2>
  <pre class="api-sample" tabindex="0" aria-label="Sample: one tool as JSON"><code>${esc(sample)}</code></pre>
</section>
<section class="about" id="mcp" aria-labelledby="mcp-h">
  <h2 id="mcp-h">For AI assistants: the MCP server</h2>
  <p>AI assistants that support the Model Context Protocol can look up these facts directly. Add this address as a remote MCP server (Streamable HTTP):</p>
  <p><code>${esc(SITE + MCP_PATH)}</code></p>
  <p>It is listed on Glama, where you can see its health checks and try its tools before you add it: <a href="https://glama.ai/mcp/connectors/com.openorbia/open-orbia" target="_blank" rel="noopener">OpenOrbia on Glama</a>.</p>
  <p>It shows up as "${esc(SERVER_INFO.name)}". Read-only, no key, no sign-up; rate-limited per visitor. Its tools:</p>
  <dl class="facts">${TOOL_DEFS.map(t => `<div><dt><code>${esc(t.name)}</code></dt><dd>${esc(t.description)}</dd></div>`).join('')}</dl>
  <p>In Claude Code, for example (<a href="https://code.claude.com/docs/en/mcp" target="_blank" rel="noopener">Claude Code docs</a>, "Option 1: Add a remote HTTP server"):</p>
  <pre class="api-sample" tabindex="0" aria-label="Command: add the OpenOrbia MCP server to Claude Code"><code>claude mcp add --transport http openorbia ${esc(SITE + MCP_PATH)}</code></pre>
  <p>Other MCP clients take the same address in their config (a remote server of type "http"):</p>
  <pre class="api-sample" tabindex="0" aria-label="MCP client configuration"><code>${esc(JSON.stringify({ mcpServers: { openorbia: { type: 'http', url: SITE + MCP_PATH } } }, null, 2))}</code></pre>
  <p>Or call it directly with JSON-RPC over HTTP:</p>
  <pre class="api-sample" tabindex="0" aria-label="curl: call the search_free_tools tool"><code>${esc(`curl -s ${SITE}${MCP_PATH} \\
  -H "content-type: application/json" \\
  -H "accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_free_tools","arguments":{"query":"meeting notes","no_card":true}}}'`)}</code></pre>
  <p class="tool-note">It answers with the same facts as the tool pages, the tool's OpenOrbia page and its sources. It never shows vote counts while a Launch Week is open, and stores nothing about you beyond a short-lived rate-limit counter (a keyed hash, not your IP).</p>
</section>
<section class="about cat-more" aria-labelledby="rules-h">
  <h2 id="rules-h">Please</h2>
  <ul>
    <li>Link to the tool's OpenOrbia page (<code>url</code>) or its sources when you show a fact, and keep "Not confirmed" as it is: it means the docs do not say.</li>
    <li>Free tiers change. Check <code>sources</code> before you rely on one, and <a href="/contact/">tell us</a> if a fact is out of date.</li>
    <li>Fetch it at most once an hour; it changes only when facts are rechecked.</li>
  </ul>
  <p class="tool-note">The same facts are in <a href="/llms.txt">llms.txt</a> and <a href="/llms-full.txt">llms-full.txt</a> for AI assistants. <a href="/how-we-check/">How we check tools</a></p>
</section>`;
  return layout({
    title: 'Tools API: free AI tools as JSON | OpenOrbia',
    description: 'A free, read-only JSON API of every tool listed on OpenOrbia, with free tier, card, catch and sources. No key needed, plus an MCP server for AI assistants.',
    path: '/developers/',
    body,
  });
}

export const developersResponse = () => new Response(renderDevelopers(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
