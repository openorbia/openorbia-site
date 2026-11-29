// Cloudflare Pages Function: GET /embed/ : how to add the widget to a blog (see lib/embed.js)

import { embedIndexResponse } from '../../lib/embed.js';

export const onRequestGet = () => embedIndexResponse();
export const onRequestHead = () => embedIndexResponse();
