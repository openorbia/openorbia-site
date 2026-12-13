// The one description of OpenOrbia as an organization, for search engines and AI assistants (schema.org Organization and WebSite).
// The homepage (public/index.html) carries the same nodes by hand; test/organization.test.js fails if the two drift apart.
// The About page uses these nodes too, so the page that is "about" the organization also defines it.

import { SOCIAL, FOUNDER } from './footer.js';

const SITE = 'https://www.openorbia.com';

export const ORGANIZATION = {
  '@type': 'Organization',
  '@id': `${SITE}/#organization`,
  name: 'OpenOrbia',
  url: SITE,
  logo: `${SITE}/icon-512.png`,
  description: 'Free AI tools: open source, or a real free plan, no trial or card to sign up. New launches every Monday for productivity, automation, careers and security.',
  founder: { '@type': 'Person', name: FOUNDER.name },
  foundingDate: '2026',
  sameAs: [SOCIAL.linkedin.href, SOCIAL.x.href, SOCIAL.github.href],
};

export const WEBSITE = {
  '@type': 'WebSite',
  '@id': `${SITE}/#website`,
  name: 'OpenOrbia',
  url: SITE,
  publisher: { '@id': `${SITE}/#organization` },
};
