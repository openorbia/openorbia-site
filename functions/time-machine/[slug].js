// Cloudflare Pages Function: GET /time-machine/<slug>/ (see lib/time-machine.js)
import { toolTimelineResponse } from '../../lib/time-machine.js';

export const onRequestGet = ctx => toolTimelineResponse(ctx);
export const onRequestHead = ctx => toolTimelineResponse(ctx);
