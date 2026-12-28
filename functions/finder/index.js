// Cloudflare Pages Function: GET /finder/, the AI Finder (see lib/finder.js)

import { finderResponse } from '../../lib/finder.js';

export const onRequestGet = () => finderResponse();
export const onRequestHead = () => finderResponse();
