// Cloudflare Pages Function: GET /workspace/, My Workspace (see lib/workspace.js)

import { workspaceResponse } from '../../lib/workspace.js';

export const onRequestGet = () => workspaceResponse();
export const onRequestHead = () => workspaceResponse();
