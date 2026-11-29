# OpenOrbia MCP server: design proposal (not built)

Status: proposal for the founder to review. Nothing here is built or deployed. It builds on the read-only Launch List API
(`/api/tools.json`, documented at `/developers/`).

## Goal

Let AI assistants that support the Model Context Protocol (Claude, ChatGPT and others) answer "what free AI tool can I use for X?"
from OpenOrbia's checked facts, with the catch and the sources, instead of from memory.

## What it would expose (read-only)

| Tool | Input | Returns |
|---|---|---|
| `search_free_tools` | `query` (text), optional `audience` (biz, job, sec), `no_card` (bool), `works_with_local_ai` (bool), `setup` | Up to 10 matching tools, each with free tier, card, the catch, the OpenOrbia URL and sources |
| `get_tool` | `slug` | One tool's full facts, as in `/api/tools.json` |
| `this_weeks_launches` | none | The current Launch Week's launches (names, taglines, links), never vote counts while voting is open |
| `free_alternatives` | `paid_tool` (e.g. "zapier") | The `/alternatives/<slug>/` list, once that page exists |

No write tools: no voting, submitting, emailing or anything that changes data. Search uses the same matching as the Launch List
filters (`public/assets/launch-filters.js`), so the agent and the site agree.

## Two ways to ship it

**A. Remote server on the existing Cloudflare Pages project (recommended)**

- One endpoint, for example `https://openorbia.com/mcp`, as a Pages Function using MCP's Streamable HTTP transport.
- It reads the same `TOOLS` module the site uses (no extra data copy) and the D1 database only for `this_weeks_launches`.
- No auth, because the data is public; per-IP rate limiting with the existing `rate_limits` table and `lib/ratelimit.js`.
- Pros: nothing to install for users; always the current facts. Cons: new public endpoint to watch; MCP library added to Functions.

**B. Small local package (stdio)**

- A tiny npm package that runs on the user's machine and fetches `/api/tools.json` (cached for an hour).
- Pros: no new server surface; easy to review. Cons: users must install it; older copies keep working against API v1 only.

Recommendation: start with A, read-only, rate-limited, behind a feature flag so it can be switched off without a deploy.

## Rules it must keep

- Same facts as the tool pages, never more: "Not confirmed" stays "Not confirmed". Every answer includes the tool URL and sources.
- Founder tools (SOC Range) keep their label, and are never ranked first or called a "best pick". HexStrike AI is never featured.
- No vote counts while a week is open (the site hides them too), and no maker contact details or private-store data, ever.
- Tool text is OpenOrbia's own data, but descriptions are treated as data, not instructions, when shown to the agent.
- Logs: no request bodies or IPs kept beyond what rate limiting already stores.

## Open questions for the founder

1. Remote (A) or local package (B) first?
2. Name: "OpenOrbia" in MCP client lists, or "OpenOrbia free AI tools"?
3. Should `this_weeks_launches` be in v1, or tools only?
4. List it in public MCP directories once it is live?

## If approved, the build would be

One PR: `functions/mcp/` (endpoint and middleware), `lib/mcp.js` (tool definitions over `TOOLS` and the launch queries),
tests for every tool's output and for the rules above, a `/developers/` section, and `SECURITY.md` notes. Commands for any MCP
library would be copied from its official docs, with the section cited, as CLAUDE.md requires.
