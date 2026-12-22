// POST /api/webhooks/stripe: Stripe says a Checkout session was paid (lib/boost.js). Every request must carry Stripe's signature.
import { handleStripeWebhook } from '../../../lib/boost.js';

export const onRequestPost = ctx => handleStripeWebhook({ request: ctx.request, env: ctx.env, waitUntil: p => ctx.waitUntil(p) });
