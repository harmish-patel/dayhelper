import { normalizeCareRoutineInput } from '@alsli-lite/shared/dist/occurrence/careRoutineInput';

import type {
  CareRoutineCategory,
  CareRoutineInput,
  RepeatFrequency,
  Weekday,
} from '../../gql/graphql';
import { parseDate } from '../../utils/date';

export const CATEGORY_OPTIONS: { value: CareRoutineCategory; label: string }[] =
  [
    { value: 'MOBILITY', label: 'Mobility' },
    { value: 'BREATHING', label: 'Breathing' },
    { value: 'SPEECH', label: 'Speech' },
    { value: 'SELF_CARE', label: 'Self-care' },
  ];

export const FREQUENCY_OPTIONS: {
  value: Extract<RepeatFrequency, 'DAILY' | 'WEEKLY' | 'MONTHLY'>;
  label: string;
  unit: string;
}[] = [
  { value: 'DAILY', label: 'Daily', unit: 'day(s)' },
  { value: 'WEEKLY', label: 'Weekly', unit: 'week(s)' },
  { value: 'MONTHLY', label: 'Monthly', unit: 'month(s)' },
];

// Sunday first, as in the design's weekday buttons; index = Date#getDay().
export const WEEKDAYS: { value: Weekday; letter: string; name: string }[] = [
  { value: 'SUNDAY', letter: 'S', name: 'Sunday' },
  { value: 'MONDAY', letter: 'M', name: 'Monday' },
  { value: 'TUESDAY', letter: 'T', name: 'Tuesday' },
  { value: 'WEDNESDAY', letter: 'W', name: 'Wednesday' },
  { value: 'THURSDAY', letter: 'T', name: 'Thursday' },
  { value: 'FRIDAY', letter: 'F', name: 'Friday' },
  { value: 'SATURDAY', letter: 'S', name: 'Saturday' },
];

// What the add sheet holds. `startDate` is "YYYY-MM-DD", `time` "HH:MM" (24 h); `duration` and
// `interval` are what is typed. `weekdays` stays null until the user picks one: until then the
// selection is the start date's weekday, so it follows the start date.
export type CareRoutineForm = {
  title: string;
  category: CareRoutineCategory;
  startDate: string;
  time: string;
  duration: string;
  frequency: (typeof FREQUENCY_OPTIONS)[number]['value'];
  interval: string;
  weekdays: Weekday[] | null;
  instructions: string;
};

export function initialForm(today: string): CareRoutineForm {
  return {
    title: '',
    category: 'MOBILITY',
    startDate: today,
    time: '10:00',
    duration: '15',
    frequency: 'DAILY',
    interval: '1',
    weekdays: null,
    instructions: '',
  };
}

// The weekday of a "YYYY-MM-DD" day.
export function weekdayOfDate(date: string): Weekday {
  return WEEKDAYS[parseDate(date).getDay()].value;
}

// The weekdays shown selected: the user's choice, or the start date's weekday.
export function selectedWeekdays(form: CareRoutineForm): Weekday[] {
  return form.weekdays ?? [weekdayOfDate(form.startDate)];
}

// Largest accepted values: keeps the numbers inside GraphQL Int and finite.
export const MAX_DURATION_MINUTES = 1440;
export const MAX_INTERVAL = 365;

// Only digits are kept in the duration and interval fields.
export function digitsOnly(text: string): string {
  return text.replace(/\D/g, '');
}

// Whether the title would be accepted: the same rule the server applies (shared).
export function hasValidTitle(title: string): boolean {
  try {
    normalizeCareRoutineInput({ title });
    return true;
  } catch {
    return false;
  }
}

// The form as the API takes it, or null while it cannot be sent (no usable title, or an interval
// that is empty or zero). An empty duration is sent as null (no duration). Text rules are the
// server's, from the same shared function the Save button uses.
export function toCareRoutineInput(
  form: CareRoutineForm,
): CareRoutineInput | null {
  const interval = Number(form.interval);
  if (!Number.isInteger(interval) || interval < 1 || interval > MAX_INTERVAL)
    return null;
  const duration = form.duration === '' ? null : Number(form.duration);
  if (
    duration !== null &&
    (!Number.isInteger(duration) ||
      duration < 1 ||
      duration > MAX_DURATION_MINUTES)
  )
    return null;
  let text: { title: string; instructions: string | null };
  try {
    text = normalizeCareRoutineInput({
      title: form.title,
      instructions: form.instructions,
    });
  } catch {
    return null;
  }
  return {
    title: text.title,
    instructions: text.instructions,
    category: form.category,
    scheduleFrom: form.startDate,
    timeOfDay: form.time,
    durationMinutes: duration,
    repeat: {
      frequency: form.frequency,
      interval,
      weekdays: form.frequency === 'WEEKLY' ? selectedWeekdays(form) : null,
    },
  };
}
