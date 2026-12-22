// Which repeat anchor ("schedule from" date) an edited care routine is saved with (alsli-lite-docs#43,
// R37). A picked date wins; otherwise a changed repeat restarts at today; otherwise the stored anchor
// stays, so saving only a title or a time never moves a monthly or every-N routine. Pure: no input is
// changed. Throws the shared plain InvalidInputError, never a GraphQLError.
import { isRealCalendarDate } from '../date/calendar';
import { InvalidInputError } from '../date/errors';

export interface EditScheduleFromInput {
  /** The anchor stored on the routine being edited (YYYY-MM-DD). */
  storedScheduleFrom: string;
  /** The device's today (YYYY-MM-DD). */
  today: string;
  /** The date the user picked, or null/undefined for none. */
  pickedDate?: string | null;
  /** True when frequency, interval or days were changed in the sheet. */
  repeatChanged: boolean;
}

/** Returns the anchor to send: pickedDate, else today if the repeat changed, else storedScheduleFrom. */
export function editScheduleFrom(input: EditScheduleFromInput): string {
  const { storedScheduleFrom, today, pickedDate, repeatChanged } = input;
  if (!isRealCalendarDate(storedScheduleFrom)) {
    throw new InvalidInputError('The stored start date is not a real date.');
  }
  if (!isRealCalendarDate(today))
    throw new InvalidInputError('Today is not a real date.');
  const picked =
    pickedDate === null || pickedDate === undefined ? null : pickedDate;
  if (picked !== null) {
    if (!isRealCalendarDate(picked)) {
      throw new InvalidInputError('The picked date is not a real date.');
    }
    return picked;
  }
  return repeatChanged ? today : storedScheduleFrom;
}
