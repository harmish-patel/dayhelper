// Which start date ("schedule from") and total count an edited appointment series is saved with
// (alsli-lite-docs#49, R37). Saving only a title or a time must not move the series' start or change the
// card's "N occurrences", while a changed repeat restarts today (or tomorrow when today's visit is
// already logged). Pure: no input is changed. Throws the shared plain InvalidInputError, never a
// GraphQLError.
import { addDays, isRealCalendarDate } from '../date/calendar';
import { InvalidInputError } from '../date/errors';
import { RepeatRule, countOccurrencesBefore } from './recurrence';

export interface EditAppointmentScheduleInput {
  /** The start stored on the appointment being edited (YYYY-MM-DD). */
  storedScheduleFrom: string;
  /** The stored repeat rule; null = a one-off. */
  storedRule: RepeatRule | null;
  /** The next visit on or after today, or null/undefined when the series has ended. */
  nextVisit?: string | null;
  /** The device's today (YYYY-MM-DD). */
  today: string;
  /** True when today's visit is already logged. */
  todayLogged: boolean;
  /** The date the user picked (the form's date for a one-off), or null/undefined for none. */
  pickedDate?: string | null;
  /** True when frequency, interval or days were changed in the sheet. */
  repeatChanged: boolean;
  /** The "N occurrences" the sheet shows (remaining visits), or null/undefined when the repeat does not end after a count. */
  shownCount?: number | null;
  /** The sheet's "ends on" date, or null/undefined; passed through unchanged. */
  endsOn?: string | null;
}

export interface EditedAppointmentSchedule {
  /** schedule_from to send. */
  scheduleFrom: string;
  /** repeat_count to send; null = the repeat does not end after a count, or a one-off. */
  occurrenceCount: number | null;
  /** repeat_ends_on to send, as given. */
  endsOn: string | null;
}

function assertReal(value: unknown, message: string): asserts value is string {
  if (!isRealCalendarDate(value)) throw new InvalidInputError(message);
}

/** Returns the start and total count to send for an edited appointment. */
export function editAppointmentSchedule(
  input: EditAppointmentScheduleInput,
): EditedAppointmentSchedule {
  const { storedScheduleFrom, storedRule, today, todayLogged, repeatChanged } =
    input;
  assertReal(storedScheduleFrom, 'The stored start date is not a real date.');
  assertReal(today, 'Today is not a real date.');
  const nextVisit = input.nextVisit ?? null;
  if (nextVisit !== null)
    assertReal(nextVisit, 'The next visit is not a real date.');
  const picked = input.pickedDate ?? null;
  if (picked !== null)
    assertReal(picked, 'The picked date is not a real date.');
  const endsOn = input.endsOn ?? null;
  if (endsOn !== null) assertReal(endsOn, 'The end date is not a real date.');
  const shown = input.shownCount ?? null;
  if (shown !== null && (!Number.isInteger(shown) || shown < 0)) {
    throw new InvalidInputError(
      'The shown count must be a whole number, 0 or more.',
    );
  }

  const oneOff = storedRule === null && !repeatChanged;
  if (oneOff)
    return {
      scheduleFrom: picked ?? storedScheduleFrom,
      occurrenceCount: null,
      endsOn,
    };

  if (picked !== null)
    return { scheduleFrom: picked, occurrenceCount: shown, endsOn };
  if (repeatChanged) {
    return {
      scheduleFrom: todayLogged ? addDays(today, 1) : today,
      occurrenceCount: shown,
      endsOn,
    };
  }

  // Repeat unchanged, no date picked: the stored start stays. The sheet shows what remains, so the
  // total to store is that plus what the stored rule had already used up before the next visit.
  // A shown count is kept whatever the stored end is (alsli-lite-docs#50): an edit may turn a
  // "Never" or "On <date>" end into "After n".
  let occurrenceCount: number | null = null;
  if (shown !== null && storedRule !== null) {
    if (nextVisit !== null) {
      occurrenceCount =
        shown +
        countOccurrencesBefore(storedRule, storedScheduleFrom, nextVisit);
    } else if (storedRule.occurrenceCount != null) {
      occurrenceCount = storedRule.occurrenceCount;
    } else if (storedRule.endsOn != null) {
      // Ended on a date: everything up to and including that day is used up.
      const dayAfter = addDays(storedRule.endsOn, 1);
      occurrenceCount =
        shown +
        countOccurrencesBefore(storedRule, storedScheduleFrom, dayAfter);
    } else {
      occurrenceCount = shown;
    }
  }
  return { scheduleFrom: storedScheduleFrom, occurrenceCount, endsOn };
}
