// The next visit of an appointment, the order of the upcoming list, and how many visits of a series
// remain (ARCHITECTURE.md §7.3, §7.10, §7.11; R37). One rule here so the Appointments list, its
// count, the edit sheet and Profile's "NEXT VISIT" agree in every service and the local-only app.
// Pure: copied unchanged into the local-only app (§7.4).
import { addDays } from '../date/calendar';
import { InvalidInputError } from '../date/today';
import { TIME_PATTERN } from './generation';
import { DatedVisit, isVisitLogged } from './logged';
import { orderVisits } from './visitOrder';
import {
  RepeatRule,
  assertDate,
  countOccurrencesBefore,
  nextOnOrAfter,
} from './recurrence';

const LAST_DATE = '9999-12-31';

/** What the rule needs from one appointment: the template plus its visit rows. One-offs too. */
export interface ScheduledAppointment {
  /** Tie-break only (A to Z). */
  title: string;
  /** The series anchor, or the date of a one-off. */
  scheduleFrom: string;
  /** null = one-off. */
  rule: RepeatRule | null;
  /** "HH:MM" (24 h). */
  timeOfDay: string;
  /** This appointment's rows. A date with no row counts as not logged. */
  visits: readonly DatedVisit[];
}

/** One card of the upcoming list: the appointment and its next visit. */
export interface UpcomingVisit<T extends ScheduledAppointment> {
  /** The object passed in, unchanged. */
  appointment: T;
  /** Its next visit's date. */
  date: string;
  /** Copied from the appointment. */
  timeOfDay: string;
}

/**
 * The date of the appointment's next visit, or null when it has none. The first occurrence of the
 * rule on or after today; if that is today and today's visit is logged, the first occurrence after
 * today. Only the row dated today is ever read: a later date is upcoming whether or not it is
 * logged, an earlier one is past.
 */
export function nextVisitDate(
  appointment: ScheduledAppointment,
  today: string,
): string | null {
  assertDate(today, 'today');
  const { rule, scheduleFrom, visits } = appointment;
  // Only rows dated today are read (and validated); any logged one counts, whatever the row order.
  const logged = visits
    .filter((v) => v.date === today)
    .map(isVisitLogged)
    .includes(true);
  const first = nextOnOrAfter(rule, scheduleFrom, today);
  if (first === null || first > today) return first;
  if (!logged) return first;
  // The last day the calendar has: nothing comes after it.
  if (today === LAST_DATE) return null;
  return nextOnOrAfter(rule, scheduleFrom, addDays(today, 1));
}

/**
 * One entry per appointment that has a next visit, soonest first, in the order of `orderVisits`
 * (date, timeOfDay, title A to Z, then the input order). The first entry is the next visit overall.
 */
export function upcomingAppointments<T extends ScheduledAppointment>(
  appointments: readonly T[],
  today: string,
): UpcomingVisit<T>[] {
  const entries: UpcomingVisit<T>[] = [];
  for (const appointment of appointments) {
    if (typeof appointment.title !== 'string') {
      throw new InvalidInputError('A title must be text.');
    }
    if (
      typeof appointment.timeOfDay !== 'string' ||
      !TIME_PATTERN.test(appointment.timeOfDay)
    ) {
      throw new InvalidInputError('A time must be HH:MM.');
    }
    const date = nextVisitDate(appointment, today);
    if (date !== null)
      entries.push({ appointment, date, timeOfDay: appointment.timeOfDay });
  }
  // The keys passed their checks above and in nextVisitDate, so orderVisits cannot refuse them.
  const keyed = entries.map((entry) => ({
    title: entry.appointment.title,
    date: entry.date,
    timeOfDay: entry.timeOfDay,
    entry,
  }));
  return orderVisits(keyed).map((k) => k.entry);
}

/**
 * How many visits of the series are left, the next visit counting itself. Only for a series that
 * ends after a number of visits (rule.occurrenceCount set); null for a one-off, an open series and
 * a series that ends on a date. 0 when it has ended. Counts occurrences of the rule, not rows, so
 * it may run past the rows that exist. Counts without building a list, so a huge count is fine.
 */
export function visitsRemaining(
  appointment: ScheduledAppointment,
  today: string,
): number | null {
  const { rule, scheduleFrom } = appointment;
  const next = nextVisitDate(appointment, today);
  if (rule == null || rule.occurrenceCount == null) return null;
  if (next === null) return 0;
  // What is left is the total minus the occurrences before the next visit: exact for any count.
  return (
    rule.occurrenceCount - countOccurrencesBefore(rule, scheduleFrom, next)
  );
}
