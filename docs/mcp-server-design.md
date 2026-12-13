# OpenOrbia MCP server: design

Status: built as option A (`lib/mcp.js`, `functions/mcp/`, tests in `test/mcp.test.js`), live at `https://www.openorbia.com/mcp` once
deployed. It builds on the read-only Launch List API (`/api/tools.json`, documented at `/developers/`).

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

- One endpoint, for example `https://www.openorbia.com/mcp`, as a Pages Function using MCP's Streamable HTTP transport.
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

## Founder's decisions (2026-11-29)

1. Remote endpoint (A) first.
2. Name in MCP client lists: "OpenOrbia free AI tools".
3. `this_weeks_launches` is in v1, with tools.
4. Yes, list it in public MCP directories once it is live. The founder submits the listings from their own accounts.

## How it was built

- No MCP library: the server is a small hand-written JSON-RPC handler, so nothing new is added to Functions. It follows the MCP
  spec (modelcontextprotocol.io/specification) for Streamable HTTP and is dual-era. Modern 2026-07-28 requests carry the version
  in `params._meta` and mirrored headers, with `server/discover` and no sessions. Legacy 2025-03-26 to 2025-11-25 requests use the
  `initialize` handshake, answered statelessly. Every answer is one JSON object, and GET or DELETE gets 405.
- `Origin` is checked: browser pages may call it only from openorbia.com, its preview hosts, or localhost (for the MCP Inspector).
  Requests with no Origin, from assistants' servers and desktop apps, are allowed.
- Rate limit: 60 requests per minute per visitor, in the same `rate_limits` table and keyed the same way as clicks.
- Off switch: set `MCP_ENABLED=off` in the Pages project's environment variables. Like any variable change, it takes effect on
  the next deploy.
- `free_alternatives` uses the `/alternatives/` pages that now exist. `this_weeks_launches` sorts by name and never includes vote
  counts.
