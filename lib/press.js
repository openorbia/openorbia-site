// Publications OpenOrbia has been featured in. Each entry is a real, published article, with the title and date exactly as the
// publication shows them. Shown as "Featured in" on the About page and in llms.txt (the byline is kept here for the record, not shown).

import { FOUNDER } from './footer.js';

export const PRESS = [
  {
    title: 'How to Evaluate the Privacy and Security Claims of Free AI Tools',
    outlet: 'Cybersecurity Insiders',
    url: 'https://www.cybersecurity-insiders.com/how-to-evaluate-the-privacy-and-security-claims-of-free-ai-tools/',
    date: '2026-12-09',
    by: FOUNDER.name,   // "By Khaja Syed, IT professional and Founder, OpenOrbia"
  },
];

export const pressDate = iso => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
