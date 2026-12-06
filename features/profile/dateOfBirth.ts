// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import { isRealCalendarDate } from '@alsli-lite/shared/dist/date/calendar';
import { EARLIEST_PICKER_DATE } from '../../shared/utils/date';
import { InvalidInputError } from '@alsli-lite/shared/dist/date/errors';
import { assertPatientProfileDates } from '@alsli-lite/shared/dist/profile/patientProfile';

export type DobParts = { month: string; day: string; year: string };

export const NOT_A_REAL_DATE = 'Enter a real date';
export const YEAR_TOO_EARLY = `Enter a year from ${EARLIEST_PICKER_DATE.getFullYear()} on`;

export const EMPTY_DOB: DobParts = { month: '', day: '', year: '' };

// The three boxes as they are typed, from a saved "YYYY-MM-DD" (or nothing).
export function partsFromIso(value: string | null): DobParts {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return EMPTY_DOB;
  return { year: match[1], month: match[2], day: match[3] };
}

export function partsFromDate(date: Date): DobParts {
  return {
    year: String(date.getFullYear()).padStart(4, '0'),
    month: String(date.getMonth() + 1).padStart(2, '0'),
    day: String(date.getDate()).padStart(2, '0'),
  };
}

// Month and day count as typed at 2 digits, so the "0" of "07" is not judged on its own.
export function isComplete(parts: DobParts): boolean {
  return (
    /^\d{2}$/.test(parts.month) &&
    /^\d{2}$/.test(parts.day) &&
    /^\d{4}$/.test(parts.year)
  );
}

// What the boxes mean: the ISO date (null while empty or wrong) and the reason it is wrong.
// Nothing here knows a calendar rule: the real-date and not-in-the-future rules are shared's (R37);
// this only assembles the string (month and day zero-padded, the year exactly 4 digits).
export function readDob(
  parts: DobParts,
  today: string,
): { value: string | null; error: string | null } {
  const { month, day, year } = parts;
  if (month === '' && day === '' && year === '') {
    return { value: null, error: null };
  }
  if (
    !/^\d{1,2}$/.test(month) ||
    !/^\d{1,2}$/.test(day) ||
    !/^\d{4}$/.test(year)
  ) {
    return { value: null, error: NOT_A_REAL_DATE };
  }
  if (Number(year) < EARLIEST_PICKER_DATE.getFullYear()) {
    return { value: null, error: YEAR_TOO_EARLY };
  }
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  if (!isRealCalendarDate(iso)) return { value: null, error: NOT_A_REAL_DATE };
  try {
    assertPatientProfileDates(
      { dateOfBirth: iso, diagnosisYearMonth: null },
      today,
    );
  } catch (caught) {
    if (caught instanceof InvalidInputError) {
      return { value: null, error: caught.message };
    }
    throw caught;
  }
  return { value: iso, error: null };
}
