// Cloudflare Pages Function: GET /wanted/ (see lib/wanted.js)

import { wantedResponse } from '../../lib/wanted.js';

export const onRequestGet = () => wantedResponse();
export const onRequestHead = () => wantedResponse();
