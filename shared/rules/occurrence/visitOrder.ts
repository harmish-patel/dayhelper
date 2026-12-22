// The one order of visits in a list (ARCHITECTURE.md §7.4; R37; alsli-lite-docs#34): the upcoming
// list, a day, the week strip and the Past list all use it, in every service and the local-only app.
// Pure, no dependencies: copied unchanged into the local-only app.
import { InvalidInputError } from '../date/errors';
import { TIME_PATTERN } from './generation';
import { assertDate } from './recurrence';

/** What the order needs from one visit. Extra fields on your own object are fine. */
export interface OrderableVisit {
  /** Tie-break only (A to Z). */
  title: string;
  /** "YYYY-MM-DD", a real date. */
  date: string;
  /** "HH:MM" (24 h), with a leading zero. */
  timeOfDay: string;
}

/** 'oldest_first' (default): upcoming, a day, the week strip. 'newest_first': the Past list. */
export type VisitOrderDirection = 'oldest_first' | 'newest_first';

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Time, then title A to Z: the part visits and care routines share (alsli-lite-docs#40). `sign` -1
// reverses only the time (the Past list); titles stay A to Z. Not locale aware, so Node and Hermes
// agree. Returning 0 keeps the input order, because Array.prototype.sort is stable (ES2019).
function compareTimeThenTitle(
  a: { title: string; timeOfDay: string },
  b: { title: string; timeOfDay: string },
  sign: 1 | -1,
): number {
  return (
    sign * compareText(a.timeOfDay, b.timeOfDay) ||
    compareText(a.title.toLowerCase(), b.title.toLowerCase()) ||
    compareText(a.title, b.title)
  );
}

// Date (reversed when newest first), then the shared time-then-title compare.
function compareVisits(
  a: OrderableVisit,
  b: OrderableVisit,
  direction: VisitOrderDirection,
) {
  const sign = direction === 'newest_first' ? -1 : 1;
  return sign * compareText(a.date, b.date) || compareTimeThenTitle(a, b, sign);
}

function assertOrderable(visit: unknown): asserts visit is OrderableVisit {
  if (typeof visit !== 'object' || visit === null) {
    throw new InvalidInputError('A visit must be an object.');
  }
  const { title, date, timeOfDay } = visit as Record<string, unknown>;
  if (typeof title !== 'string')
    throw new InvalidInputError('A visit title must be text.');
  assertDate(date, 'A visit date');
  // Name the time only when it is a string: a Symbol or a circular object cannot go in a message.
  if (typeof timeOfDay !== 'string') {
    throw new InvalidInputError('A visit time must be text "HH:MM".');
  }
  if (!TIME_PATTERN.test(timeOfDay)) {
    // Echo at most 20 characters, so a huge value cannot reach logs or the client in full.
    const shown =
      timeOfDay.length > 20 ? `${timeOfDay.slice(0, 20)}...` : timeOfDay;
    throw new InvalidInputError(
      `A visit time must be HH:MM, got ${JSON.stringify(shown)}.`,
    );
  }
}

/**
 * A new array of the same objects, in order: date, then timeOfDay, then title A to Z
 * (case-insensitive, then by code unit), then the input order. 'newest_first' reverses only the
 * date and the time; titles stay A to Z and equal visits keep the input order. The input is not
 * changed. Builds only the returned copy.
 */
export function orderVisits<T extends OrderableVisit>(
  visits: readonly T[],
  direction: VisitOrderDirection = 'oldest_first',
): T[] {
  if (direction !== 'oldest_first' && direction !== 'newest_first') {
    throw new InvalidInputError(
      'The direction must be oldest_first or newest_first.',
    );
  }
  for (const visit of visits) assertOrderable(visit);
  return [...visits].sort((a, b) => compareVisits(a, b, direction));
}

/** What the order needs from one care routine. Extra fields on your own object are fine. */
export interface OrderableCareRoutine {
  /** Tie-break only (A to Z). */
  title: string;
  /** "HH:MM" (24 h), with a leading zero. */
  timeOfDay: string;
  /**
   * "YYYY-MM-DD", a real date: set it on every routine of a list that spans days (a week), and the
   * list is ordered by date first. Leave it off every routine of a one-day list (Tasks, Journal).
   */
  date?: string;
}

function assertOrderableRoutine(
  routine: unknown,
): asserts routine is OrderableCareRoutine {
  if (typeof routine !== 'object' || routine === null) {
    throw new InvalidInputError('A routine must be an object.');
  }
  const { title, timeOfDay, date } = routine as Record<string, unknown>;
  if (typeof title !== 'string')
    throw new InvalidInputError('A routine title must be text.');
  if (date !== undefined) assertDate(date, 'A routine date');
  if (typeof timeOfDay !== 'string') {
    throw new InvalidInputError('A routine time must be text "HH:MM".');
  }
  if (!TIME_PATTERN.test(timeOfDay)) {
    const shown =
      timeOfDay.length > 20 ? `${timeOfDay.slice(0, 20)}...` : timeOfDay;
    throw new InvalidInputError(
      `A routine time must be HH:MM, got ${JSON.stringify(shown)}.`,
    );
  }
}

/**
 * The one order of care routines in a list (alsli-lite-docs#40, #42): a new array of the same
 * objects. Without dates: timeOfDay (earliest first), then title A to Z (case-insensitive, then by
 * code unit), then the input order. When the routines carry a `date` (a list over several days),
 * date (earliest first) comes before all of that. Either every routine has a date or none does:
 * a mix throws InvalidInputError. Earliest first only: there is no direction. The input is not
 * changed.
 */
export function orderCareRoutines<T extends OrderableCareRoutine>(
  routines: readonly T[],
): T[] {
  for (const routine of routines) assertOrderableRoutine(routine);
  const dated = routines.filter((r) => r.date !== undefined).length;
  if (dated !== 0 && dated !== routines.length) {
    throw new InvalidInputError(
      'Either every routine has a date or none does.',
    );
  }
  return [...routines].sort(
    (a, b) =>
      compareText(a.date ?? '', b.date ?? '') || compareTimeThenTitle(a, b, 1),
  );
}
