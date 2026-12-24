// Cloudflare Pages Function: GET /state-of-free-ai/ (see lib/state-of-free-ai.js)
import { stateResponse } from '../../lib/state-of-free-ai.js';

export const onRequestGet = () => stateResponse();
export const onRequestHead = () => stateResponse();
