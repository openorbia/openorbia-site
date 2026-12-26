// Share cards (og:image) for tool pages: public/og/tool/<slug>.jpg, drawn by scripts/build-og.mjs (npm run build:og).
//
// A card shows only what rarely changes: the tool's name, its one-line description, its audience and its logo. No free-tier facts,
// so a card can never contradict the page. data/og-cards.json keeps a fingerprint of those inputs for each card; a page uses its card
// only while the fingerprint still matches, and falls back to the site's own image otherwise (a renamed tool, a new description, a
// tool added before the cards were rebuilt). So a stale card is never shown, and nothing breaks when the cards are not rebuilt.

import CARDS from '../data/og-cards.json' with { type: 'json' };
import { categoryName } from './html.js';

const SITE = 'https://www.openorbia.com';
export const CARD_VERSION = 1;   // bump when the design changes, so every card is redrawn

// FNV-1a, 32-bit: small, synchronous and the same in Node and in Workers
const fnv = s => { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };

export const cardInputs = tool => ({ v: CARD_VERSION, name: tool.name, description: tool.description, audience: categoryName(tool.category), logo: tool.logo || '' });
export const cardFingerprint = tool => fnv(JSON.stringify(cardInputs(tool)));
export const cardPath = tool => `/og/tool/${tool.slug}.jpg`;

// the card's absolute URL when it is up to date, or null (the page then keeps the site's image)
export const toolCardImage = (tool, cards = CARDS) => (cards[tool.slug] === cardFingerprint(tool) ? SITE + cardPath(tool) : null);
