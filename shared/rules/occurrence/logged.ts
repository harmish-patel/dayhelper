// What counts as logged, and which visits are upcoming or past (ARCHITECTURE.md §7.3, §7.10; R9,
// R17, G14). One rule here so counts, chips and lists in every service agree, and the local-only
// app later. Pure: copied unchanged into the local-only app (§7.4, R37).
import { InvalidInputError } from '../date/errors';
import { assertDate } from './recurrence';

export type VisitOutcome = 'attended' | 'cancelled' | 'missed';

const OUTCOMES: readonly string[] = ['attended', 'cancelled', 'missed'];

/** A dose row. No day-note field on purpose: the medication day note never counts (G14). */
export interface LoggedDose {
  /** When the dose was ticked; null or missing means not ticked. */
  takenAt?: Date | string | null;
}

/** A care routine session row. */
export interface LoggedSession {
  done: boolean;
  /** The session note, or the reason it was skipped. */
  note?: string | null;
}

/** A visit row. No prep-notes field on purpose: prep notes never count (R9). */
export interface LoggedVisit {
  outcome?: VisitOutcome | null;
  visitSummary?: string | null;
}

/** A visit with its own date ("YYYY-MM-DD"). */
export interface DatedVisit extends LoggedVisit {
  date: string;
}

function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

/** A dose counts as logged when it has a ticked time. */
export function isDoseLogged(dose: LoggedDose): boolean {
  return dose.takenAt != null;
}

/**
 * A session counts as logged when it is done (note or not), or is not done but has a non-blank
 * note. Tests `done` by truthiness: SQLite gives 0 and 1.
 */
export function isSessionLogged(session: LoggedSession): boolean {
  if (session.done) return true;
  return hasText(session.note);
}

/** A visit counts as logged with an outcome, or with a non-blank summary. Prep notes never count. */
export function isVisitLogged(visit: LoggedVisit): boolean {
  if (visit.outcome != null) {
    if (!OUTCOMES.includes(visit.outcome)) {
      throw new InvalidInputError(
        'The visit outcome must be attended, cancelled or missed.',
      );
    }
    return true;
  }
  return hasText(visit.visitSummary);
}

/** Upcoming: the date is after today, or is today and nothing is logged. */
export function isVisitUpcoming(visit: DatedVisit, today: string): boolean {
  assertDate(today, 'today');
  assertDate(visit.date, 'date');
  if (visit.date > today) return true;
  if (visit.date < today) {
    // Still validates the outcome, so a bad row is refused the same way everywhere.
    isVisitLogged(visit);
    return false;
  }
  return !isVisitLogged(visit);
}

/** Past: the opposite of upcoming (before today, or today and logged). */
export function isVisitPast(visit: DatedVisit, today: string): boolean {
  return !isVisitUpcoming(visit, today);
}

/**
 * True for a past-dated visit with nothing logged (drives "Needs outcome log" and the banner
 * count). A visit today is still upcoming, so it never needs an outcome.
 */
export function visitNeedsOutcome(visit: DatedVisit, today: string): boolean {
  assertDate(today, 'today');
  assertDate(visit.date, 'date');
  return visit.date < today && !isVisitLogged(visit);
}

/** Splits visits into upcoming and past, keeping the input order within each list. */
export function splitVisits<T extends DatedVisit>(
  visits: readonly T[],
  today: string,
): { upcoming: T[]; past: T[] } {
  assertDate(today, 'today');
  const upcoming: T[] = [];
  const past: T[] = [];
  for (const visit of visits) {
    (isVisitUpcoming(visit, today) ? upcoming : past).push(visit);
  }
  return { upcoming, past };
}
