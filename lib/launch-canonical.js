// Which address a launch page names as its canonical. During a Launch Week (and before it) the launch page is its own canonical,
// so the maker's page can be found in search while people vote. Once the week's voting has closed, a launch that also has a
// directory page (/tool/<slug>/) names that page instead: the two share most of their text, and Search Console reported them as
// "Duplicate, Google chose different canonical" (2026-12-20). The directory page is the one kept up to date after launch.

import { launchClosesAt } from './time.js';
import { toolBySlug } from '../public/assets/tools.js';

// -> the path to put in <link rel="canonical"> for this launch at time `now`
export function launchCanonicalPath(launch, now = Date.now()) {
  const own = `/launch/${launch.slug}/`;
  const closesAt = launchClosesAt(launch.launch_date);
  if (Number.isNaN(closesAt) || now < closesAt) return own;
  return toolBySlug(launch.slug) ? `/tool/${launch.slug}/` : own;
}

// true when the launch page points search engines elsewhere, so the sitemap leaves it out
export const launchHasOtherCanonical = (launch, now = Date.now()) => launchCanonicalPath(launch, now) !== `/launch/${launch.slug}/`;
