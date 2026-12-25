// Cloudflare Pages Function: GET /map/, the orbit map of every tool (see lib/orbit-map.js)

import { mapResponse } from '../../lib/orbit-map.js';

export const onRequestGet = () => mapResponse();
export const onRequestHead = () => mapResponse();
