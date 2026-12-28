// Cloudflare Pages Function: GET /hub/, the OpenOrbia AI Hub (see lib/hub.js)

import { hubResponse } from '../../lib/hub.js';

export const onRequestGet = () => hubResponse();
export const onRequestHead = () => hubResponse();
