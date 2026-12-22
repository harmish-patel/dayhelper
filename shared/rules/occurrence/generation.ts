// Row generation: which dose slots a medication has, and how far ahead and over which range a
// service makes rows (ARCHITECTURE.md §7.1, decision R32). Pure and dependency-free on purpose, like
// recurrence.ts: copied unchanged into the local-only app (§7.4, R37). No SQL, no locking; each
// service loads the template, calls these, and writes the result.
//
// A time is "HH:MM" (24 h). Postgres `time` reads back as "08:00:00": trim it before calling.

import { addDays, fromDayNumber, toDayNumber } from '../date/calendar';
import { readLimit } from '../date/limits';
import { InvalidInputError } from '../date/today';
import { assertDate } from './recurrence';

/** R32: rows are generated at least this many days past today. */
export const HORIZON_DAYS = 90;

/** One dose slot of a medication: the row's slot key minus the medication id. */
export interface DoseSlot {
  /** "YYYY-MM-DD" */
  date: string;
  /** "HH:MM" */
  timeOfDay: string;
}

/** What the dose generator needs from a medication template (medications repeat daily, R22). */
export interface DoseSchedule {
  /** medications.start_date */
  startDate: string;
  /** medications.end_date, inclusive; null = open. */
  endDate?: string | null;
  /** medication_schedule_times: at least one, distinct "HH:MM". */
  times: string[];
}

/** A closed date range, both ends inclusive. */
export interface DateRange {
  from: string;
  to: string;
}

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function assertDoseSchedule(schedule: DoseSchedule): void {
  assertDate(schedule.startDate, 'startDate');
  if (schedule.endDate != null) {
    assertDate(schedule.endDate, 'endDate');
    // end = start - 1 is allowed: a medication ended before it began (the column CHECK agrees).
    if (schedule.endDate < addDays(schedule.startDate, -1)) {
      throw new InvalidInputError('The end date is before the start date.');
    }
  }
  const { times } = schedule;
  if (
    !Array.isArray(times) ||
    times.length === 0 ||
    !times.every((t) => typeof t === 'string' && TIME_PATTERN.test(t)) ||
    new Set(times).size !== times.length
  ) {
    throw new InvalidInputError(
      'A medication needs at least one time, each HH:MM and different.',
    );
  }
}

/**
 * Every dose slot in [from, to]: each time on each day from startDate to endDate (criterion 12).
 * Sorted by date, then time.
 */
export function dosesInRange(
  schedule: DoseSchedule,
  from: string,
  to: string,
): DoseSlot[] {
  assertDoseSchedule(schedule);
  assertDate(from, 'from');
  assertDate(to, 'to');

  const first = from > schedule.startDate ? from : schedule.startDate;
  const last =
    schedule.endDate != null && schedule.endDate < to ? schedule.endDate : to;
  const times = [...schedule.times].sort();
  const slots: DoseSlot[] = [];
  // Walk day numbers, not addDays(date, 1): a range ending on 9999-12-31 has no next day.
  for (
    let d = toDayNumber(first), lastDay = toDayNumber(last);
    d <= lastDay;
    d++
  ) {
    const date = fromDayNumber(d);
    for (const timeOfDay of times) slots.push({ date, timeOfDay });
  }
  return slots;
}

/**
 * The first day on or after `date` that has doses: max(date, startDate) if that is <= endDate
 * (or endDate is null), else null (the medication has ended). The medication counterpart of
 * nextOnOrAfter; validates the schedule like dosesInRange.
 */
export function nextDoseDate(
  schedule: DoseSchedule,
  date: string,
): string | null {
  assertDoseSchedule(schedule);
  assertDate(date, 'date');
  const next = date > schedule.startDate ? date : schedule.startDate;
  return schedule.endDate != null && next > schedule.endDate ? null : next;
}

/**
 * R32, §7.1: the last date rows are generated through after a save:
 * max(today + HORIZON_DAYS, nextOccurrence). nextOccurrence = null (the series or medication has
 * ended) gives today + HORIZON_DAYS. Callers pass the template's first occurrence AFTER today, so
 * the horizon still reaches the next one once today's is logged (a yearly visit today):
 *   appointments, routines: nextOnOrAfter(rule, scheduleFrom, addDays(today, 1))   (rule = null for a one-off)
 *   medications:            nextDoseDate(schedule, addDays(today, 1))
 * The edit planner (occurrencePlan.ts) computes it this way itself.
 */
export function generationHorizon(
  today: string,
  nextOccurrence: string | null,
): string {
  assertDate(today, 'today');
  if (nextOccurrence !== null) assertDate(nextOccurrence, 'nextOccurrence');
  const horizon = addDays(today, HORIZON_DAYS);
  return nextOccurrence !== null && nextOccurrence > horizon
    ? nextOccurrence
    : horizon;
}

/**
 * Top-up on read (§7.1): which dates a read through `through` must generate first, or null if none.
 * Returns { from: generatedThrough + 1, to } with to = min(through, endDate, readLimit(today)) when
 * that is non-empty (criteria 14, 33-1..3). The caller generates that range from the current
 * template, then sets generated_through = to. endDate is the template's end_date (or a series'
 * repeat_ends_on), null when open. A read past the limit tops up to the limit only, and when rows
 * already reach it (a save's horizon may pass it) the result is null: the read shows the stored
 * rows and makes none. Never throws for a far read. `today` is the client's, or readToday() for a
 * read that takes none (§7.5). Callers must run assertPlausibleToday(today) first (this only checks
 * that `today` is a real date), or a far-off `today` moves the limit with it.
 */
export function rangeToGenerate(
  generatedThrough: string,
  through: string,
  endDate: string | null | undefined,
  today: string,
): DateRange | null {
  assertDate(generatedThrough, 'generatedThrough');
  assertDate(through, 'through');
  if (endDate != null) assertDate(endDate, 'endDate');
  const limit = readLimit(today);

  let to = through < limit ? through : limit;
  if (endDate != null && endDate < to) to = endDate;
  // Checked before addDays, so generatedThrough = 9999-12-31 is "nothing to do", not an error.
  if (generatedThrough >= to) return null;
  return { from: addDays(generatedThrough, 1), to };
}
