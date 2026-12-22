// POST /api/checkout/boost: opens a Stripe Checkout session for a Launchpad Boost (lib/boost.js)
import { handleCheckout } from '../../../lib/boost.js';

export const onRequestPost = ctx => handleCheckout({ request: ctx.request, env: ctx.env });
