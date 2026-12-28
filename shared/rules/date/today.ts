// Rules about the phone's "today". Pure: it throws its own plain error.

import { isRealCalendarDate } from './calendar';
import { InvalidInputError } from './errors';

// Re-exported so `import { InvalidInputError } from './date/today'` keeps working (0.5.0 API).
export { InvalidInputError };

const HOUR_MS = 60 * 60 * 1000;
// The westmost (Baker Island) and eastmost (Kiritimati) UTC offsets in use on Earth.
const EARLIEST_OFFSET_HOURS = -12;
const LATEST_OFFSET_HOURS = 14;

function toDateString(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The calendar date at UTC-12 and at UTC+14 right now: every date that is "today" somewhere. */
export function plausibleToday(now: Date = new Date()): {
  earliest: string;
  latest: string;
} {
  return {
    earliest: toDateString(now.getTime() + EARLIEST_OFFSET_HOURS * HOUR_MS),
    latest: toDateString(now.getTime() + LATEST_OFFSET_HOURS * HOUR_MS),
  };
}

/** Throws unless `today` is a real calendar date that is the current date somewhere on Earth. */
export function assertPlausibleToday(
  today: string,
  now: Date = new Date(),
): void {
  const { earliest, latest } = plausibleToday(now);
  // The window spans at most three dates, so the middle one is a candidate too. Requiring a real
  // calendar date first keeps 2026-11-31 out when the window straddles a month end.
  const candidates = new Set([earliest, toDateString(now.getTime()), latest]);
  if (!isRealCalendarDate(today) || !candidates.has(today)) {
    throw new InvalidInputError("Today's date is not a valid current date.");
  }
}

/**
 * The date a save plans from: the phone's own date, or the earlier date its sheet was opened on,
 * however long ago. Throws unless `today`, the phone's date, is plausible (assertPlausibleToday)
 * and `planDate` is a real calendar date not after it. Only saves made from a sheet (and their
 * previews) take an earlier date; everything that acts at the tap passes the phone's date alone.
 */
export function assertPlanDate(
  planDate: string,
  today: string = planDate,
  now: Date = new Date(),
): void {
  assertPlausibleToday(today, now);
  if (!isRealCalendarDate(planDate) || planDate > today) {
    throw new InvalidInputError("Today's date is not a valid current date.");
  }
}

/** Throws if `date` is after `today`. Call assertPlausibleToday first so `today` is known valid. */
export function assertNotAfter(date: string, today: string): void {
  if (date > today) {
    throw new InvalidInputError('The date is after today.');
  }
}
