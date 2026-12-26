// Cloudflare Pages Function: GET /price-watch/ (see lib/price-watch.js)
import { priceWatchResponse } from '../../lib/price-watch.js';

export const onRequestGet = () => priceWatchResponse();
export const onRequestHead = () => priceWatchResponse();
