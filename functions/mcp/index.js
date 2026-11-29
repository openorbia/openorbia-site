// Cloudflare Pages Function: /mcp, the OpenOrbia MCP server (see lib/mcp.js and docs/mcp-server-design.md). POST only; other methods
// get 405 from the same handler.

import { mcpResponse } from '../../lib/mcp.js';

export const onRequest = ctx => mcpResponse(ctx);
