// Cloudflare Pages Function: GET /time-machine/?date=YYYY-MM-DD (see lib/time-machine.js)
import { timeMachineResponse } from '../../lib/time-machine.js';

export const onRequestGet = ctx => timeMachineResponse(ctx);
export const onRequestHead = ctx => timeMachineResponse(ctx);
