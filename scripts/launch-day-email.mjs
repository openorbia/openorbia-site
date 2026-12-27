#!/usr/bin/env node
// Sends the launch-day email (lib/launch-day.js) to the launch inbox through Brevo. Run by .github/workflows/launch-day-email.yml on
// Monday mornings, once the new Launch Week is open.
//
//   node scripts/launch-day-email.mjs            send it (needs the BREVO_API_KEY environment variable)
//   node scripts/launch-day-email.mjs --dry-run  print the email and send nothing
//
// Without BREVO_API_KEY it prints the email and a note, and exits 0, so the workflow never fails just because the key isn't set yet.
// The key is never printed.

import { readFileSync } from 'node:fs';
import { launchDayEmail } from '../lib/launch-day.js';
import { BREVO_URL, SENDER } from '../lib/email.js';

const TO = 'launch@openorbia.com';
const data = JSON.parse(readFileSync(new URL('../data/launches.json', import.meta.url), 'utf8'));
const mail = launchDayEmail(data.launches, Date.now());
if (!mail) { console.log('No Launch Week is open right now: nothing to send.'); process.exit(0); }
console.log(`${mail.subject}\n\n${mail.text}`);

const key = process.env.BREVO_API_KEY;
if (process.argv.includes('--dry-run')) process.exit(0);
if (!key) {
  console.log('::warning::Not sent: the BREVO_API_KEY repository secret is not set (Settings > Secrets and variables > Actions).');
  process.exit(0);
}
const res = await fetch(BREVO_URL, {
  method: 'POST',
  headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
  body: JSON.stringify({ sender: SENDER, to: [{ email: TO }], subject: mail.subject, htmlContent: mail.html, textContent: mail.text }),
  signal: AbortSignal.timeout(15000),
});
if (!res.ok) { console.error(`Brevo answered HTTP ${res.status}: not sent.`); process.exit(1); }
console.log(`Sent to ${TO}.`);
