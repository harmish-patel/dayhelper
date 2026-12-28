import { healthCategoryLabel } from '../../../shared/platformFeatures';
import { editScheduleFrom } from '../../../shared/rules/occurrence/editScheduleFrom';
import { normalizeCareRoutineInput } from '../../../shared/rules/occurrence/careRoutineInput';

import type {
  CareRoutineCategory,
  CareRoutineInput,
  RepeatFrequency,
  Weekday,
} from '../../../shared/types';
import { parseDate } from '../../../shared/utils/date';

export const CATEGORY_OPTIONS: { value: CareRoutineCategory; label: string }[] =
  [
    {
      value: 'HEALTH',
      get label() {
        return healthCategoryLabel();
      },
    },
    { value: 'HOME', label: 'Home' },
    { value: 'ERRANDS', label: 'Errands' },
    { value: 'PERSONAL', label: 'Personal' },
  ];

// The unit after "Every" for a frequency the buttons do not offer.
export const YEARLY_UNIT = 'year(s)';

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
  // Wider than the buttons offer: a stored yearly routine keeps its frequency when edited.
  frequency: RepeatFrequency;
  interval: string;
  weekdays: Weekday[] | null;
  instructions: string;
};

export function initialForm(today: string): CareRoutineForm {
  return {
    title: '',
    category: 'PERSONAL',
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

// Largest accepted values: keeps the numbers inside a 32-bit integer and finite.
export const MAX_DURATION_MINUTES = 1440;
export const MAX_INTERVAL = 365;

// Only digits are kept in the duration and interval fields.
export function digitsOnly(text: string): string {
  return text.replace(/\D/g, '');
}

// Whether the title would be accepted: the same rule the data layer applies (shared).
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
// data layer's, from the same shared function the Save button uses.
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

// A stored routine as the edit sheet reads it.
export type StoredRoutine = {
  title: string;
  category: CareRoutineCategory;
  timeOfDay: string;
  durationMinutes?: number | null;
  instructions?: string | null;
  scheduleFrom: string;
  repeat: {
    frequency: RepeatFrequency;
    interval: number;
    weekdays?: readonly Weekday[] | null;
  };
};

// The edit sheet's starting fields: the routine's own, with "STARTS" (`startDate`) set to
// today. A frequency the buttons cannot show (yearly) is kept as stored, with none selected.
export function formFromRoutine(
  routine: StoredRoutine,
  today: string,
): CareRoutineForm {
  return {
    title: routine.title,
    category: routine.category,
    startDate: today,
    time: routine.timeOfDay,
    duration:
      routine.durationMinutes != null ? String(routine.durationMinutes) : '',
    frequency: routine.repeat.frequency,
    interval: String(routine.repeat.interval),
    weekdays:
      routine.repeat.frequency === 'WEEKLY' && routine.repeat.weekdays?.length
        ? [...routine.repeat.weekdays]
        : null,
    instructions: routine.instructions ?? '',
  };
}

// Whether the sheet's frequency, interval or days differ from the stored routine's.
export function repeatChanged(
  form: CareRoutineForm,
  routine: StoredRoutine,
): boolean {
  if (form.frequency !== routine.repeat.frequency) return true;
  if (Number(form.interval) !== routine.repeat.interval) return true;
  if (form.frequency !== 'WEEKLY') return false;
  const days = (list: readonly string[]) => [...list].sort().join();
  return days(selectedWeekdays(form)) !== days(routine.repeat.weekdays ?? []);
}

// The edit sheet's form as the API takes it. The anchor ("scheduleFrom") is shared's choice:
// the date the user picked, else today if the repeat changed, else the routine's own. The same
// input goes to the dry run and the save, so the live line and the save agree.
export function toEditInput(
  form: CareRoutineForm,
  routine: StoredRoutine,
  today: string,
  pickedDate: string | null,
): CareRoutineInput | null {
  const input = toCareRoutineInput(form);
  if (!input) return null;
  return {
    ...input,
    scheduleFrom: editScheduleFrom({
      storedScheduleFrom: routine.scheduleFrom,
      today,
      pickedDate,
      repeatChanged: repeatChanged(form, routine),
    }),
  };
}
