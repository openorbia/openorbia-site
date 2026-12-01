# Measurement, backlinks and AI-assistant visibility

Plan only. Nothing here changes the site, adds cookies, or adds paid placement.

## Measurement (privacy-first)
- Already counted: outbound clicks per tool per day (`data-tool`, `click-beacon.js`). No cookies, no visitor IDs.
- Weekly review (Monday): top tools by clicks, `/request/` volume, `/developers/` and `/mcp` hits (Cloudflare dashboard), launch-week submissions.
- Cloudflare Web Analytics (cookieless) is already allowed by the CSP; turning it on is a dashboard switch the founder decides.
- Campaign links use `public/assets/utm-builder.js` (never on tool links to makers' sites).
- Monthly questions: which pages bring visitors, which tool pages get a "Get it" click, which `/request/` questions had no match (add to the Launch List queue).

## Backlinks (earned, never bought)
1. Maker badge: each listed tool may link back to its OpenOrbia page; offer the snippet after listing.
2. Launch-week winners: a short post per winner (their page, their link).
3. Curated lists of open-source AI tools (awesome-lists): submit by pull request where the list's rules allow.
4. Communities (Show HN, r/selfhosted, r/LocalLLaMA): post only when it follows the community's rules and says the founder runs OpenOrbia.
5. The free API and MCP server: submit to MCP server registries.

## AI-assistant visibility
- Already live: `llms.txt`, `llms-full.txt`, `/api/tools.json`, `/mcp`, BreadcrumbList JSON-LD, unique tool titles and descriptions.
- Monthly manual test (keep a dated note): ask ChatGPT, Claude, Gemini and Perplexity ten fixed prompts, e.g. "free open source meeting transcriber with no card", "free alternative to <paid tool>", "is <tool> free?". Note whether OpenOrbia is cited, whether the facts match the tool page, and any wrong free-tier claims.
- We cannot control assistant results; never claim rankings.
