// Cloudflare Pages Function: GET /about/ (see lib/about.js)

import { aboutResponse } from '../../lib/about.js';

export const onRequestGet = () => aboutResponse();
export const onRequestHead = () => aboutResponse();
