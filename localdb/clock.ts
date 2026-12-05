import { toISODateString } from '../shared/utils/date';

// The one time source of the data layer: timestamps and "today" come from here, never from `new
// Date()` in a module, so a test fixes them. `localToday()` is always the phone's own date, never
// input (R-L27; lint forbids readToday under localdb/).
let now: () => Date = () => new Date();

// ISO 8601 UTC with milliseconds, which sorts as text, e.g. 2026-12-04T09:30:00.000Z.
export function nowIso(): string {
  return now().toISOString();
}

export function localToday(): string {
  return toISODateString(now());
}

// The phone's current date and time (what the screens that cap a choice at today read).
export function currentDate(): Date {
  return now();
}

export function setNowForTests(next: (() => Date) | null): void {
  now = next ?? (() => new Date());
}
