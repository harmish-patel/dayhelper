export function formatDate(
  value: string,
  options: Intl.DateTimeFormatOptions = {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  },
): string {
  return new Date(value).toLocaleDateString('en-US', options);
}

export function formatDateTime(value: string): string {
  const datePart = formatDate(value, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = new Date(value).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart}\n${timePart}`;
}

export function calculateAge(dateOfBirth: string): number {
  const dob = new Date(dateOfBirth);
  const today = new Date();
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
  return new Date(value)
    .toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
    .replace(' ', " '");
}

// Local calendar date -> "YYYY-MM-DD", reading local getFullYear/getMonth/getDate rather than
// Date#toISOString() (which converts to UTC first and can silently shift the date by a day
// near local midnight, depending on timezone). When matching this against a server-provided
// date-only string (e.g. `entryDate`), remember `new Date("2026-07-05")` parses that string as
// UTC midnight — converting it to a local calendar date needs the same care, not a plain
// `new Date(value)` followed by this function.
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
