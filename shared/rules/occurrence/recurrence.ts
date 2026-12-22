// Repeat rules: on which dates a medication, routine or appointment occurs (ARCHITECTURE.md §7.3,
// proposal §2.3, decisions R18, R28). Pure and dependency-free on purpose: this file is copied
// unchanged into the local-only app (§7.4, R37), so it uses UTC arithmetic only and throws the plain
// InvalidInputError, never a GraphQLError.
//
// Conventions: a date is a "YYYY-MM-DD" string; every list is ascending without duplicates;
// a null rule is a one-off (repeat_frequency IS NULL), everywhere.

import {
  LAST_DAY_NUMBER,
  LAST_YEAR,
  dayNumberOf,
  daysInMonth,
  fromDayNumber,
  isRealCalendarDate,
  toDayNumber,
  weekdayOf,
} from '../date/calendar';
import { InvalidInputError } from '../date/today';

/** How a template repeats. Maps 1:1 to the repeat_* columns (proposal §2.8). */
export type RepeatFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RepeatRule {
  /** repeat_frequency; 'yearly' is appointments only (the service's CHECK enforces that). */
  frequency: RepeatFrequency;
  /** repeat_interval: every N days / weeks / months / years; whole number >= 1. */
  interval: number;
  /** repeat_weekdays: bitmask, bit 0 = Sunday (R18), 1..127; weekly only; null = anchor's weekday. */
  weekdays?: number | null;
  /** repeat_ends_on: last possible date, inclusive; >= scheduleFrom. */
  endsOn?: string | null;
  /** repeat_count: stop after N real occurrences from scheduleFrom; whole number >= 1. */
  occurrenceCount?: number | null;
}

const FREQUENCIES: readonly RepeatFrequency[] = [
  'daily',
  'weekly',
  'monthly',
  'yearly',
];
const ALL_WEEKDAYS_MASK = 127;

/** Throws InvalidInputError naming the argument unless `value` is a real "YYYY-MM-DD" date. */
export function assertDate(
  value: unknown,
  name: string,
): asserts value is string {
  if (!isRealCalendarDate(value)) {
    throw new InvalidInputError(`${name} is not a valid date.`);
  }
}

function isWholeAtLeastOne(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isValidMask(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= ALL_WEEKDAYS_MASK
  );
}

/**
 * Throws InvalidInputError unless the rule is valid for this anchor (criterion 15). Services call it
 * on every create / update / preview input before planning; the functions below call it too.
 */
export function assertValidRule(rule: RepeatRule, scheduleFrom: string): void {
  assertDate(scheduleFrom, 'scheduleFrom');
  if (!FREQUENCIES.includes(rule.frequency)) {
    throw new InvalidInputError(
      'The repeat frequency must be daily, weekly, monthly or yearly.',
    );
  }
  if (!isWholeAtLeastOne(rule.interval)) {
    throw new InvalidInputError(
      'The repeat interval must be a whole number of at least 1.',
    );
  }
  if (rule.weekdays != null) {
    if (rule.frequency !== 'weekly') {
      throw new InvalidInputError(
        'Weekdays can only be set on a weekly repeat.',
      );
    }
    if (!isValidMask(rule.weekdays)) {
      throw new InvalidInputError(
        'The weekdays must be a bitmask from 1 to 127.',
      );
    }
  }
  if (rule.endsOn != null && rule.occurrenceCount != null) {
    throw new InvalidInputError(
      'A repeat can end on a date or after a number of times, not both.',
    );
  }
  if (
    rule.occurrenceCount != null &&
    !isWholeAtLeastOne(rule.occurrenceCount)
  ) {
    throw new InvalidInputError(
      'The number of times must be a whole number of at least 1.',
    );
  }
  if (rule.endsOn != null) {
    assertDate(rule.endsOn, 'endsOn');
    if (rule.endsOn < scheduleFrom) {
      throw new InvalidInputError(
        "The end date is before the schedule's start.",
      );
    }
  }
}

/**
 * The rule as it is stored: validated, and a weekly rule with no weekdays gets the anchor's weekday
 * bit (criterion 5). Services store this, so the column CHECK "weekly needs weekdays" always holds.
 */
export function normalizeRule(
  rule: RepeatRule,
  scheduleFrom: string,
): RepeatRule {
  assertValidRule(rule, scheduleFrom);
  const weekdays =
    rule.frequency === 'weekly'
      ? (rule.weekdays ?? 1 << weekdayOf(toDayNumber(scheduleFrom)))
      : null;
  return {
    frequency: rule.frequency,
    interval: rule.interval,
    weekdays,
    endsOn: rule.endsOn ?? null,
    occurrenceCount: rule.occurrenceCount ?? null,
  };
}

/**
 * Every day the rule lands on from the anchor onward, ignoring how it ends, ascending, as day
 * numbers. Each loop steps one repeat period and stops once a period starts past 9999-12-31, so it
 * always ends; callers stop it much earlier.
 */
function* candidateDays(rule: RepeatRule, anchor: string): Generator<number> {
  const anchorDay = toDayNumber(anchor);
  const [year, month, day] = anchor.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  const step = rule.interval;

  switch (rule.frequency) {
    case 'daily':
      for (let d = anchorDay; d <= LAST_DAY_NUMBER; d += step) yield d;
      return;

    case 'weekly': {
      // Weeks are 7-day blocks counted from the anchor (floor(elapsedDays / 7), as the design's
      // matchesRecurrencePattern does), not calendar weeks; every N-th block is active.
      const anchorWeekday = weekdayOf(anchorDay);
      const mask = rule.weekdays ?? 1 << anchorWeekday;
      for (
        let blockStart = anchorDay;
        blockStart <= LAST_DAY_NUMBER;
        blockStart += 7 * step
      ) {
        for (let offset = 0; offset < 7; offset++) {
          const d = blockStart + offset;
          if (d > LAST_DAY_NUMBER) return;
          if (mask & (1 << ((anchorWeekday + offset) % 7))) yield d;
        }
      }
      return;
    }

    case 'monthly':
      // The anchor's day of month, every N months; a month without that day is skipped (R28).
      for (let monthIndex = month - 1; ; monthIndex += step) {
        const y = year + Math.floor(monthIndex / 12);
        const m = (monthIndex % 12) + 1;
        if (y > LAST_YEAR) return;
        if (day <= daysInMonth(y, m)) yield dayNumberOf(y, m, day);
      }

    case 'yearly':
      // The anchor's month and day, every N years; 29 February occurs in leap years only.
      for (let y = year; y <= LAST_YEAR; y += step) {
        if (day <= daysInMonth(y, month)) yield dayNumberOf(y, month, day);
      }
      return;
  }
}

/** The occurrences of a validated rule from the anchor on, stopping where the rule ends. */
function* seriesDays(rule: RepeatRule, anchor: string): Generator<number> {
  const lastDay =
    rule.endsOn != null ? toDayNumber(rule.endsOn) : LAST_DAY_NUMBER;
  let remaining = rule.occurrenceCount ?? Infinity;
  for (const d of candidateDays(rule, anchor)) {
    if (d > lastDay || remaining <= 0) return;
    remaining--; // only real occurrences count toward occurrenceCount (criterion 7)
    yield d;
  }
}

/**
 * Every date in [from, to] (both inclusive) on which the template occurs, anchored at scheduleFrom.
 * rule = null is a one-off: [scheduleFrom] if it falls in the range, else [].
 * Never returns a date before scheduleFrom (criterion 10).
 */
export function occurrencesInRange(
  rule: RepeatRule | null,
  scheduleFrom: string,
  from: string,
  to: string,
): string[] {
  assertDate(from, 'from');
  assertDate(to, 'to');
  // == null: an omitted GraphQL field arrives as undefined and is a one-off too.
  if (rule == null) {
    assertDate(scheduleFrom, 'scheduleFrom');
    return from <= scheduleFrom && scheduleFrom <= to ? [scheduleFrom] : [];
  }
  assertValidRule(rule, scheduleFrom);
  if (from > to) return [];

  const fromDay = toDayNumber(from);
  const toDay = toDayNumber(to);
  const dates: string[] = [];
  for (const d of seriesDays(rule, scheduleFrom)) {
    if (d > toDay) break;
    if (d >= fromDay) dates.push(fromDayNumber(d));
  }
  return dates;
}

/**
 * How many occurrences fall before `date`, counted one by one without building a list. Used to
 * count what remains of an "After n" series exactly, whatever n is. Not exported from the package.
 */
export function countOccurrencesBefore(
  rule: RepeatRule,
  scheduleFrom: string,
  date: string,
): number {
  assertDate(date, 'date');
  assertValidRule(rule, scheduleFrom);
  const day = toDayNumber(date);
  let count = 0;
  for (const d of seriesDays(rule, scheduleFrom)) {
    if (d >= day) break;
    count++;
  }
  return count;
}

/**
 * The first occurrence on or after `date`, or null if the series has ended (criterion 11).
 * rule = null is a one-off: scheduleFrom if scheduleFrom >= date, else null.
 */
export function nextOnOrAfter(
  rule: RepeatRule | null,
  scheduleFrom: string,
  date: string,
): string | null {
  assertDate(date, 'date');
  // == null: an omitted GraphQL field arrives as undefined and is a one-off too.
  if (rule == null) {
    assertDate(scheduleFrom, 'scheduleFrom');
    return scheduleFrom >= date ? scheduleFrom : null;
  }
  assertValidRule(rule, scheduleFrom);

  const day = toDayNumber(date);
  for (const d of seriesDays(rule, scheduleFrom)) {
    if (d >= day) return fromDayNumber(d);
  }
  return null;
}

/**
 * GraphQL [Weekday!] (0 = Sunday .. 6 = Saturday) to the stored bitmask (R18). [] gives null
 * (= the anchor's weekday). Duplicates are allowed.
 */
export function weekdaysToMask(days: number[]): number | null {
  let mask = 0;
  for (const d of days) {
    if (!Number.isInteger(d) || d < 0 || d > 6) {
      throw new InvalidInputError(
        'Each weekday must be a whole number from 0 (Sunday) to 6 (Saturday).',
      );
    }
    mask |= 1 << d;
  }
  return mask === 0 ? null : mask;
}

/** Stored bitmask to weekday numbers, ascending (0 = Sunday). null gives []. */
export function maskToWeekdays(mask: number | null): number[] {
  if (mask === null) return [];
  if (!isValidMask(mask)) {
    throw new InvalidInputError(
      'The weekdays must be a bitmask from 1 to 127.',
    );
  }
  const days: number[] = [];
  for (let d = 0; d < 7; d++) {
    if (mask & (1 << d)) days.push(d);
  }
  return days;
}
