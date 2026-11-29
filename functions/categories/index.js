// Cloudflare Pages Function: GET /categories/ (see lib/categories-index.js)

import { categoriesResponse } from '../../lib/categories-index.js';

export const onRequestGet = () => categoriesResponse();
export const onRequestHead = () => categoriesResponse();
