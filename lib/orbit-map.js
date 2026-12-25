// /map/: every tool in the directory as a star, grouped into star systems by what it does. Built on the server from
// public/assets/tools.js (each tool's first topic picks its system), so a new tool appears on the map the day it joins /tools/, with
// no extra work. The whole map is a plain SVG of links, so it works without JavaScript; public/assets/orbit-map.js adds zoom and pan,
// the name card on hover or focus, and "find a tool". Below the map, the same tools as plain lists, one per system.

import { esc } from './html.js';
import { layout } from './layout.js';
import { asset } from './asset-versions.js';
import { TOOLS, TOPICS } from '../public/assets/tools.js';

// The systems, in the order they sit around the map, and the topics each one takes. Order matters: a tool joins the system of its
// first topic (ignoring "local-ai", which is a way of running, not a job), else of "local-ai", else "Chat & assistants".
export const SYSTEMS = [
  { key: 'chat', name: 'Chat & assistants', color: '#7fe7ff', topics: ['chat', 'chatbot-builder', 'social', 'email', 'writing', 'calendar'] },
  { key: 'code', name: 'Code', color: '#8fa8ff', topics: ['code', 'code-review'] },
  { key: 'agents', name: 'Agents & automation', color: '#a07bff', topics: ['agents', 'automation', 'browser'] },
  { key: 'models', name: 'Models & local AI', color: '#5bffc8', topics: ['models', 'local-ai'] },
  { key: 'docs', name: 'Documents & search', color: '#ffd36b', topics: ['documents', 'search', 'translation', 'seo'] },
  { key: 'media', name: 'Images, video & music', color: '#ff8ad8', topics: ['images', 'video', 'music'] },
  { key: 'voice', name: 'Voice & meetings', color: '#6bd5ff', topics: ['speech', 'transcription', 'meetings'] },
  { key: 'careers', name: 'Careers', color: '#ffb36b', topics: ['resume', 'job-search', 'interview', 'applications', 'linkedin', 'cover-letter'] },
  { key: 'security', name: 'Security', color: '#ff6b81', topics: ['llm-testing', 'llm-safety', 'pentest', 'soc', 'alert-triage'] },
];
const BY_TOPIC = new Map(SYSTEMS.flatMap(s => s.topics.map(t => [t, s])));

export function systemOf(tool) {
  const topics = TOPICS[tool.slug] || [];
  const first = topics.find(t => t !== 'local-ai' && BY_TOPIC.has(t)) || topics.find(t => BY_TOPIC.has(t));
  return first ? BY_TOPIC.get(first) : SYSTEMS[0];
}

export const W = 1600, H = 1100;
const CX = W / 2, CY = H / 2, RX = 610, RY = 385;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const r1 = n => Math.round(n * 10) / 10;

// -> [{ ...system, x, y, tools: [{ tool, x, y }] }]: systems evenly round an ellipse, tools on a sunflower spiral round their planet
export function mapLayout(tools = TOOLS) {
  const groups = new Map(SYSTEMS.map(s => [s.key, []]));
  for (const t of tools) groups.get(systemOf(t).key).push(t);
  return SYSTEMS.map((s, i) => {
    const a = -Math.PI / 2 + (i / SYSTEMS.length) * Math.PI * 2;
    const x = r1(CX + Math.cos(a) * RX), y = r1(CY + Math.sin(a) * RY);
    const list = groups.get(s.key).slice().sort((p, q) => p.name.localeCompare(q.name, 'en', { sensitivity: 'base' }));
    const stars = list.map((tool, j) => {
      const r = 52 + 10.5 * Math.sqrt(j), t = j * GOLDEN + i;
      return { tool, x: r1(x + Math.cos(t) * r), y: r1(y + Math.sin(t) * r * 0.86) };
    });
    return { ...s, x, y, tools: stars };
  });
}

export function renderMap() {
  const systems = mapLayout();
  const total = systems.reduce((n, s) => n + s.tools.length, 0);
  const orbits = systems.map(s => `<line class="om-lane" x1="${CX}" y1="${CY}" x2="${s.x}" y2="${s.y}"/>`).join('');
  const svgSystems = systems.map(s => `<g class="om-sys" data-sys="${s.key}" style="--c:${s.color}">
<circle class="om-halo" cx="${s.x}" cy="${s.y}" r="${r1(60 + 10.5 * Math.sqrt(Math.max(1, s.tools.length)))}"/>
<circle class="om-planet" cx="${s.x}" cy="${s.y}" r="22"/>
${s.tools.map(({ tool, x, y }, j) => `<a class="om-star${tool.localAI ? ' local' : ''}" href="/tool/${esc(tool.slug)}/" data-name="${esc(tool.name)}" data-desc="${esc(tool.description)}" data-sys="${esc(s.name)}"><circle cx="${x}" cy="${y}" r="${tool.localAI ? 6 : 4.6}" style="--d:${(j % 7) * 0.6}s"/><title>${esc(tool.name)}</title></a>`).join('\n')}
<text class="om-label" x="${s.x}" y="${r1(s.y - 30)}" text-anchor="middle">${esc(s.name)}</text>
<text class="om-count" x="${s.x}" y="${r1(s.y + 5)}" text-anchor="middle">${s.tools.length}</text>
</g>`).join('\n');

  const lists = systems.map(s => `<details class="om-list" style="--c:${s.color}"><summary><i aria-hidden="true"></i>${esc(s.name)} <span>${s.tools.length}</span></summary>
<ul>${s.tools.map(({ tool }) => `<li><a href="/tool/${esc(tool.slug)}/">${esc(tool.name)}</a></li>`).join('')}</ul></details>`).join('\n');

  const body = `<section class="lboard-hero om-hero"><span class="badge"><i></i>${total} tools</span><h1>The OpenOrbia <em>orbit map</em></h1>
<p>Every free AI tool in the directory, as a star. Tools that do the same job orbit the same planet. Bigger stars run on your own computer. Tap a star to open its page.</p></section>
<div class="om" id="om">
  <div class="om-bar">
    <label class="om-find"><span class="sr">Find a tool on the map</span><input id="om-q" type="search" placeholder="Find a tool…" autocomplete="off" spellcheck="false"></label>
    <span class="om-hits" id="om-hits" role="status" aria-live="polite"></span>
    <span class="om-zoom"><button type="button" class="btn ghost" data-om="in" aria-label="Zoom in">+</button><button type="button" class="btn ghost" data-om="out" aria-label="Zoom out">−</button><button type="button" class="btn ghost" data-om="reset">Reset</button></span>
  </div>
  <div class="om-view" id="om-view">
    <svg id="om-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-labelledby="om-title">
      <title id="om-title">Map of ${total} free AI tools in ${SYSTEMS.length} groups</title>
      <defs><radialGradient id="om-sun"><stop offset="0" stop-color="#fff6c9"/><stop offset=".35" stop-color="#ffd36b"/><stop offset="1" stop-color="#ffd36b" stop-opacity="0"/></radialGradient></defs>
      <g id="om-world">
        <ellipse class="om-ring" cx="${CX}" cy="${CY}" rx="${RX}" ry="${RY}"/>
        ${orbits}
        <circle cx="${CX}" cy="${CY}" r="70" fill="url(#om-sun)" class="om-sun"/>
        <text class="om-core" x="${CX}" y="${CY + 6}" text-anchor="middle">OpenOrbia</text>
        ${svgSystems}
      </g>
    </svg>
    <div class="om-card" id="om-card" hidden><b></b><span class="om-card-sys"></span><span class="om-card-desc"></span></div>
  </div>
  <p class="om-tip">Scroll or pinch to zoom, drag to move. Tap a planet's name to fly to it.</p>
</div>
<section class="om-lists" aria-labelledby="om-lists-h"><h2 id="om-lists-h">Every system, as a list</h2>
${lists}
<p><a class="btn ghost" href="/tools/">Filter all tools on /tools/</a></p></section>
<script src="${asset('orbit-map.js')}" defer></script>`;

  return layout({
    title: `Orbit map of ${total} free AI tools | OpenOrbia`,
    description: `Explore ${total} free AI tools as an interactive star map, grouped by what they do: chat, code, agents, local models, documents, media, voice, careers and security.`,
    path: '/map/',
    body,
  });
}

export const mapResponse = () => new Response(renderMap(), {
  status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
});
