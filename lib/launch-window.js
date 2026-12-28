// The launch window: two hours either side of a Monday 12:00 AM Central opening (lib/time.js), when one week's voting closes and the
// next one opens. A broken page then costs the most, so production deploys pause (scripts/check-launch-window.mjs); the founder can
// still deploy by hand with "Run workflow" and the override box ticked.
import { launchDay, launchOpensAt } from './time.js';

export const WINDOW_HOURS = 2;
const HOUR = 3600 * 1000;

const addDays = (date, n) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const isMonday = date => new Date(`${date}T12:00:00Z`).getUTCDay() === 1;

// The Monday opening (UTC ms) within WINDOW_HOURS of `ms`, or null when `ms` is outside every launch window
export function launchWindowAt(ms) {
  const today = launchDay(ms);
  for (const date of [addDays(today, -1), today, addDays(today, 1)]) {
    if (!isMonday(date)) continue;
    const opens = launchOpensAt(date);
    if (Math.abs(ms - opens) < WINDOW_HOURS * HOUR) return { date, opens, from: opens - WINDOW_HOURS * HOUR, until: opens + WINDOW_HOURS * HOUR };
  }
  return null;
}
