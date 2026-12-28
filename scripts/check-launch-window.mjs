#!/usr/bin/env node
// Stops a production deploy in the launch window (lib/launch-window.js): 10 PM Sunday to 2 AM Monday, Central.
// OVERRIDE=true (a hand-run deploy with the override box ticked) lets it through. Writes the reason to the job summary.
import { appendFileSync } from 'node:fs';
import { launchWindowAt } from '../lib/launch-window.js';

const w = launchWindowAt(Date.now());
const say = text => {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
};
if (!w) {
  say('Outside the launch window: deploying.');
} else if (process.env.OVERRIDE === 'true') {
  say(`Inside the launch window for ${w.date}, deploying anyway: override ticked by hand.`);
} else {
  const t = ms => new Date(ms).toISOString().replace('.000Z', ' UTC');
  say(`Not deployed: production deploys pause from ${t(w.from)} to ${t(w.until)}, two hours either side of the ${w.date} launch (12:00 AM Central).`);
  say('Main is merged but not live. After the window, or now if it cannot wait: Actions > Deploy > Run workflow on main (tick "override" to deploy inside the window).');
  console.log(`::error title=Launch window::Production deploy paused until ${t(w.until)}`);
  process.exit(1);
}
