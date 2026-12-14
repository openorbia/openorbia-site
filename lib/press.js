// Articles about OpenOrbia or written by its founder, in other publications. Each entry is a real, published article, with the title,
// date and byline exactly as the publication shows them. Shown on the About page and in llms.txt.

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
