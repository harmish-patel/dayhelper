// Plain calendar arithmetic on "YYYY-MM-DD" strings (ARCHITECTURE.md §7.4). UTC only, no Node APIs
// and no local-time Date methods, and the only import is the plain error in errors.ts, so this file
// runs unchanged in the local-only app.
// The day numbers below are days since 1970-01-01; callers outside src/ use the strings.

import { InvalidInputError } from './errors';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The first date isRealCalendarDate accepts (years 0000-0099 are refused). */
const FIRST_DAY_NUMBER = Date.UTC(100, 0, 1) / DAY_MS;
/** The last date a "YYYY-MM-DD" string can hold; series stop here instead of running forever. */
export const LAST_YEAR = 9999;
export const LAST_DAY_NUMBER = Date.UTC(LAST_YEAR, 11, 31) / DAY_MS;

const OUT_OF_RANGE_MESSAGE = 'The date is outside 0100-01-01 to 9999-12-31.';

/** True for a "YYYY-MM-DD" string that names a real date (no 2026-11-31, no year 0000-0099). */
export function isRealCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_ONLY_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC rolls 2026-11-31 over to 2026-12-01 and years 0-99 to 19xx; the round trip catches both.
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/** Days since 1970-01-01 for a year, month (1-12) and day. */
export function dayNumberOf(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

/** Days since 1970-01-01 for a date already known to be real. */
export function toDayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  return dayNumberOf(year, month, day);
}

/** The "YYYY-MM-DD" string for a day number. */
export function fromDayNumber(dayNumber: number): string {
  return new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday .. 6 = Saturday. 1970-01-01 was a Thursday (4). */
export function weekdayOf(dayNumber: number): number {
  return (((dayNumber + 4) % 7) + 7) % 7;
}

/** Days in a month, `month` 1-12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * `date` + `n` days (n may be negative), UTC calendar arithmetic. Services need today - 1
 * (§7.1 End) and today + 1. Throws InvalidInputError for a date that is not a real "YYYY-MM-DD"
 * date, a non-whole `n`, or a result outside 0100-01-01 .. 9999-12-31 (what a date string can hold).
 */
export function addDays(date: string, n: number): string {
  if (!isRealCalendarDate(date))
    throw new InvalidInputError('date is not a valid date.');
  if (!Number.isInteger(n))
    throw new InvalidInputError('n must be a whole number.');
  const result = toDayNumber(date) + n;
  if (result < FIRST_DAY_NUMBER || result > LAST_DAY_NUMBER) {
    throw new InvalidInputError(OUT_OF_RANGE_MESSAGE);
  }
  return fromDayNumber(result);
}
