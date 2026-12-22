// How far ahead a read may make rows, and how far back a start date may go (ARCHITECTURE.md §7.1,
// alsli-lite-docs#33). Pure and dependency-free like today.ts: copied unchanged into the local-only
// app (§7.4, R37). Every function is O(1) date arithmetic: none builds a list, so none grows with
// its input. Refusals throw InvalidInputError.

import { addDays, isRealCalendarDate, toDayNumber } from './calendar';
import { InvalidInputError } from './errors';

/** How far ahead a read tops up: today + 730 days (about two years). */
export const READ_LIMIT_DAYS = 730;
/** How far back a start date may be set or moved: today - 365 days (one year). */
export const START_DATE_LIMIT_DAYS = 365;

function assertToday(today: string): void {
  if (!isRealCalendarDate(today)) {
    throw new InvalidInputError('today is not a valid date.');
  }
}

/**
 * The last date a read may make rows for: today + READ_LIMIT_DAYS. Only checks that `today` is a real
 * date: callers must run assertPlausibleToday(today) first (or pass readToday()), or a far-off
 * `today` moves the limit with it.
 */
export function readLimit(today: string): string {
  assertToday(today);
  return addDays(today, READ_LIMIT_DAYS);
}

/** The earliest start date that may be set or moved to: today - START_DATE_LIMIT_DAYS. */
export function earliestStartDate(today: string): string {
  assertToday(today);
  return addDays(today, -START_DATE_LIMIT_DAYS);
}

export interface StartDateOptions {
  /** The start date already stored (an edit). Keeping it unchanged is always accepted. */
  currentStartDate?: string | null;
  /** A one-off appointment's date: exempt from the limit, but still a real date. */
  oneOff?: boolean;
}

/**
 * Throws unless startDate is a real date no earlier than earliestStartDate(today). An unchanged
 * start date (equal to options.currentStartDate) and a one-off appointment's date (options.oneOff)
 * are not limited. Call assertPlausibleToday(today) first, like assertNotAfter.
 */
export function assertStartDate(
  startDate: string,
  today: string,
  options: StartDateOptions = {},
): void {
  if (!isRealCalendarDate(startDate)) {
    throw new InvalidInputError('startDate is not a valid date.');
  }
  assertToday(today);
  if (options.oneOff === true) return;
  if (
    options.currentStartDate != null &&
    startDate === options.currentStartDate
  )
    return;
  if (startDate < earliestStartDate(today)) {
    throw new InvalidInputError(
      'The start date can be at most one year before today.',
    );
  }
}

/** The most days one range read may cover, both ends counted (alsli-lite-docs#42). */
export const MAX_RANGE_DAYS = 366;

/**
 * Throws InvalidInputError unless `from` and `to` are real dates, `from` is not after `to`, and the
 * range covers at most MAX_RANGE_DAYS days with both ends counted (2026-12-01 to 2026-12-01 is one).
 * O(1): it counts days, it does not list them.
 */
export function assertReadRange(from: string, to: string): void {
  if (!isRealCalendarDate(from))
    throw new InvalidInputError('from is not a valid date.');
  if (!isRealCalendarDate(to))
    throw new InvalidInputError('to is not a valid date.');
  const days = toDayNumber(to) - toDayNumber(from) + 1;
  if (days < 1)
    throw new InvalidInputError('The range must start on or before its end.');
  if (days > MAX_RANGE_DAYS) {
    throw new InvalidInputError(
      `The range can be at most ${MAX_RANGE_DAYS} days.`,
    );
  }
}
