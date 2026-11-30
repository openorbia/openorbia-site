// Cloudflare Pages Function: GET /compare/ (see lib/compare-index.js)

import { compareIndexResponse } from '../../lib/compare-index.js';

export const onRequestGet = () => compareIndexResponse();
export const onRequestHead = () => compareIndexResponse();
