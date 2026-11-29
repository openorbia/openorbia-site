// Cloudflare Pages Function: GET /directories/ (see lib/directories.js)

import { directoriesResponse } from '../../lib/directories.js';

export const onRequestGet = () => directoriesResponse();
export const onRequestHead = () => directoriesResponse();
