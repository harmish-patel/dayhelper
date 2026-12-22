// The rule for whether a medication may be removed (alsli-lite-docs#37, #109, R37). Exactly one of
// Remove and End is allowed (stopAction): a medication that started before today has past days that
// removing it would wipe, and one with a ticked dose has a recorded dose to lose, whatever the date
// says (the phone clock may be set back). Pure and plain-error, like the other date rules.

import { isRealCalendarDate } from '../date/calendar';
import { InvalidInputError, assertPlausibleToday } from '../date/today';
import { isDoseLogged, type LoggedDose } from '../occurrence/logged';
import { stopAction } from '../occurrence/occurrencePlan';

/**
 * Throws InvalidInputError unless the medication may be removed: `stopAction(startDate, today,
 * any dose logged)` must be 'remove'. `doses` are the medication's dose rows, on any date; callers
 * load them and pass them, so the rule (isDoseLogged: a ticked time) is not re-written in SQL.
 * The message is the date one when `startDate < today`, else the logged one. `today` must be a
 * plausible current date (assertPlausibleToday).
 */
export function assertRemovable(
  startDate: string,
  today: string,
  doses: readonly LoggedDose[],
  now: Date = new Date(),
): void {
  assertPlausibleToday(today, now);
  if (!isRealCalendarDate(startDate)) {
    throw new InvalidInputError('The start date is not a valid date.');
  }
  if (stopAction(startDate, today, doses.some(isDoseLogged)) === 'remove')
    return;
  if (startDate < today) {
    throw new InvalidInputError(
      'A medication that has already started cannot be removed.',
    );
  }
  throw new InvalidInputError(
    'A medication with a logged dose cannot be removed.',
  );
}
