// A value with no time ("2026-03-14", what the API sends for refill, birth and assessment
// dates) names a calendar day, not an instant. `new Date("2026-03-14")` reads it as midnight
// UTC, which west of UTC is still the day before, so a date-only value is built as local
// midnight instead. Values with a time are left to `new Date`, which converts them to the
// phone's zone as intended.
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

// Built at local NOON, not midnight: on the Android emulator (Hermes) a 1958 date built at
// midnight in America/Chicago formatted as the day before (the engine's local-time offset for
// that old date is off by an hour or so, which at midnight crosses the day boundary). Noon keeps
// the calendar day safe with up to 11 hours of error either way.
// An impossible day such as "2026-02-30" gives an invalid date rather than rolling over to
// 2 March. setFullYear keeps years 0000-0099 as written (the Date constructor maps them to 19xx).
export function parseDate(value: string): Date {
  const match = DATE_ONLY.exec(value);
  if (!match) return new Date(value);
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month - 1, day);
  const valid =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
  return valid ? date : new Date(NaN);
}

export function formatDate(
  value: string,
  options: Intl.DateTimeFormatOptions = {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  },
): string {
  return parseDate(value).toLocaleDateString('en-US', options);
}

export function formatDateTime(value: string): string {
  const datePart = formatDate(value, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = parseDate(value).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart}\n${timePart}`;
}

export function calculateAge(
  dateOfBirth: string,
  today: Date = new Date(),
): number {
  const dob = parseDate(dateOfBirth);
  let age = today.getFullYear() - dob.getFullYear();
  const hasHadBirthdayThisYear =
    today.getMonth() > dob.getMonth() ||
    (today.getMonth() === dob.getMonth() && today.getDate() >= dob.getDate());
  if (!hasHadBirthdayThisYear) age -= 1;
  return age;
}

// e.g. "2025-03-14" -> "Mar '25" (Intl gives "Mar 25"; inserting the apostrophe matches
// the mock's trend-chart axis labels).
export function formatShortMonthYear(value: string): string {
  return parseDate(value)
    .toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
    .replace(' ', " '");
}

// Local calendar date -> "YYYY-MM-DD", reading local getFullYear/getMonth/getDate rather than
// Date#toISOString() (which converts to UTC first and can silently shift the date by a day
// near local midnight, depending on timezone). To turn a server date-only string (e.g.
// `entryDate`) into a local Date first, use `parseDate`, not `new Date(value)`, which reads
// it as UTC midnight.
export function toISODateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Sunday of the week containing `date` (Sun–Sat week), at local midnight.
export function startOfWeek(date: Date): Date {
  const result = new Date(date);
  result.setDate(result.getDate() - result.getDay());
  return result;
}

// A schedule time from the server -> the label shown on a dose chip:
// "07:00" -> "7:00 AM", "13:00" -> "1:00 PM", "00:30" -> "12:30 AM". Anything that is not
// "HH:MM" (or "HH:MM:SS") is returned unchanged.
export function formatTimeOfDay(value: string): string {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match) return value;
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  return `${hour % 12 === 0 ? 12 : hour % 12}:${match[2]} ${suffix}`;
}

// A visit's day and local time of day from the server ("2026-12-08", "14:00") -> the Date the
// form's picker holds, in the phone's zone. The two parts stay apart on the server so that a
// visit at 2:00 PM stays at 2:00 PM; this only joins them for the picker.
export function combineDateAndTime(date: string, timeOfDay: string): Date {
  const result = parseDate(date);
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(timeOfDay);
  // A time that is not "HH:MM" gives an invalid Date, as parseDate does for a bad day, so a save
  // never stores a time nobody chose.
  if (!match) return new Date(NaN);
  result.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return result;
}

// The picker's Date -> the "HH:MM" (24 h) the API stores, from the local fields.
export function toTimeOfDay(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

// A visit's day and time for a card: "Friday, December 11, 2026\n2:00 PM". Built from the two
// stored parts, so the time never moves with the phone's zone.
export function formatVisitDateTime(date: string, timeOfDay: string): string {
  const datePart = formatDate(date, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return `${datePart}\n${formatTimeOfDay(timeOfDay)}`;
}

export type DoseTimesResult =
  { times: string[]; error: null } | { times: []; error: string };

// The "DOSE TIMES · COMMA SEPARATED" field -> the "HH:MM" (24 h) list the API stores. Reads
// "8:00 AM, 2:00 PM" (12 h with AM/PM) and "14:00" (24 h); a repeated time is kept once. Nothing
// usable gives an `error` to show under the field: no times at all, or the first entry that is
// not a time.
export function parseDoseTimes(text: string): DoseTimesResult {
  const entries = text
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
  if (entries.length === 0) {
    return { times: [], error: 'Add at least one dose time' };
  }
  const times: string[] = [];
  for (const entry of entries) {
    const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(entry);
    let hour = match ? Number(match[1]) : NaN;
    const minute = match ? Number(match[2]) : NaN;
    const meridiem = match?.[3]?.toLowerCase();
    const valid = meridiem ? hour >= 1 && hour <= 12 : hour >= 0 && hour <= 23;
    if (!match || !valid || minute > 59) {
      return { times: [], error: `"${entry}" is not a time` };
    }
    if (meridiem === 'am' && hour === 12) hour = 0;
    if (meridiem === 'pm' && hour !== 12) hour += 12;
    const value = `${String(hour).padStart(2, '0')}:${match[2]}`;
    if (!times.includes(value)) times.push(value);
  }
  return { times, error: null };
}

// True when the "YYYY-MM-DD" `date` is after the "YYYY-MM-DD" `today` (both the phone's local
// dates). The same rule the server applies to a save (`assertNotAfter`, issue #11).
export function isAfterToday(date: string, today: string): boolean {
  return date > today;
}

// The earliest date a birth or check-in calendar offers. Android's date dialog treats a missing
// minimumDate as 1970-01-01 (when only maximumDate is given) and moves any earlier pick to
// 1969-12-31, so every picker with a maximumDate passes this too (#120).
export const EARLIEST_PICKER_DATE = new Date(1900, 0, 1);
