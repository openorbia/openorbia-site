// Cloudflare Pages Function: GET /will-it-run/ (see lib/will-it-run.js)

import { willItRunResponse } from '../../lib/will-it-run.js';

export const onRequestGet = () => willItRunResponse();
export const onRequestHead = () => willItRunResponse();
