// Deep paths on purpose: the package root also loads Node-only modules (jsonwebtoken) that Metro
// cannot bundle for the phone.
import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import { editAppointmentSchedule } from '@alsli-lite/shared/dist/occurrence/editAppointmentSchedule';
import {
  weekdaysToMask,
  type RepeatRule as SharedRepeatRule,
} from '@alsli-lite/shared/dist/occurrence/recurrence';

import type {
  AppointmentInput,
  Modality,
  RepeatFrequency,
  Weekday,
} from '../../../gql/graphql';
import {
  MAX_INTERVAL,
  WEEKDAYS,
  weekdayOfDate,
} from '../../careRoutines/hooks/careRoutineForm';

export { digitsOnly, WEEKDAYS } from '../../careRoutines/hooks/careRoutineForm';

export const MODALITY_OPTIONS: { value: Modality; label: string }[] = [
  { value: 'IN_PERSON', label: 'In-person' },
  { value: 'TELEHEALTH', label: 'Telehealth' },
];

export type RepeatChoice = 'NEVER' | RepeatFrequency;

// What the "Repeat" block offers, in the design's order. `unit` is the word after "Repeat every".
export const REPEAT_OPTIONS: {
  value: RepeatChoice;
  label: string;
  unit: string;
}[] = [
  { value: 'NEVER', label: 'Never', unit: '' },
  { value: 'DAILY', label: 'Daily', unit: 'day(s)' },
  { value: 'WEEKLY', label: 'Weekly', unit: 'week(s)' },
  { value: 'MONTHLY', label: 'Monthly', unit: 'month(s)' },
  { value: 'YEARLY', label: 'Yearly', unit: 'year(s)' },
];

export type EndType = 'NEVER' | 'DATE' | 'COUNT';

// Largest accepted "After <n> occurrences": keeps the number inside GraphQL Int.
export const MAX_COUNT = 9999;

// What the sheet holds. `date` is "YYYY-MM-DD", `time` "HH:MM" (24 h); `interval`, `count` are what
// is typed. `weekdays` stays null until the user picks one: until then the selection is the date's
// weekday, so it follows the date.
export type AppointmentForm = {
  title: string;
  providerName: string;
  modality: Modality;
  date: string;
  time: string;
  location: string;
  notes: string;
  frequency: RepeatChoice;
  interval: string;
  weekdays: Weekday[] | null;
  endType: EndType;
  endsOn: string;
  count: string;
};

const DEFAULT_TIME = '09:00';
const DEFAULT_END_AFTER_DAYS = 28;

export function initialForm(today: string): AppointmentForm {
  return {
    title: '',
    providerName: '',
    modality: 'IN_PERSON',
    date: today,
    time: DEFAULT_TIME,
    location: '',
    notes: '',
    frequency: 'NEVER',
    interval: '1',
    weekdays: null,
    endType: 'NEVER',
    endsOn: addDays(today, DEFAULT_END_AFTER_DAYS),
    count: '1',
  };
}

// The weekdays shown selected: the user's choice, or the date's weekday.
export function selectedWeekdays(form: AppointmentForm): Weekday[] {
  return form.weekdays ?? [weekdayOfDate(form.date)];
}

// Whether the title would be accepted (the Save button's rule): anything but blank.
export function hasValidTitle(title: string): boolean {
  return title.trim().length > 0;
}

// An appointment as the edit sheet reads it: the card's next visit (`date`, `timeOfDay`) and the
// appointment's own stored schedule.
export type StoredAppointment = {
  id: string;
  title: string;
  providerName: string;
  modality: Modality;
  location: string;
  notes?: string | null;
  // The next visit's day and time (the card's NEXT OCCURRENCE).
  date: string;
  timeOfDay: string;
  // The stored anchor, and the first day the appointment ever had a visit.
  scheduleFrom: string;
  startDate: string;
  // The visits left from the next visit on, for a series that ends "after n"; else null.
  visitsRemaining?: number | null;
  repeat: {
    frequency: RepeatFrequency;
    interval: number;
    weekdays?: readonly Weekday[] | null;
    endsOn?: string | null;
    occurrenceCount?: number | null;
  } | null;
};

// The edit sheet's starting fields: the next visit's date and time, the repeat filled in, and for
// an "After n" end the visits that remain.
export function formFromStored(stored: StoredAppointment): AppointmentForm {
  const repeat = stored.repeat;
  const counted = repeat?.occurrenceCount != null;
  return {
    title: stored.title,
    providerName: stored.providerName,
    modality: stored.modality,
    date: stored.date,
    time: stored.timeOfDay,
    location: stored.location,
    notes: stored.notes ?? '',
    frequency: repeat?.frequency ?? 'NEVER',
    interval: String(repeat?.interval ?? 1),
    weekdays:
      repeat?.frequency === 'WEEKLY' && repeat.weekdays?.length
        ? [...repeat.weekdays]
        : null,
    endType: repeat?.endsOn ? 'DATE' : counted ? 'COUNT' : 'NEVER',
    endsOn: repeat?.endsOn ?? addDays(stored.date, DEFAULT_END_AFTER_DAYS),
    count: String(
      counted ? (stored.visitsRemaining ?? repeat?.occurrenceCount) : 1,
    ),
  };
}

// Whether the sheet's frequency, interval or days differ from the stored ones. Changing only
// what the series ends on does not count.
export function repeatChanged(
  form: AppointmentForm,
  stored: StoredAppointment,
): boolean {
  const was = stored.repeat;
  if (form.frequency !== (was?.frequency ?? 'NEVER')) return true;
  if (!was) return false;
  if (Number(form.interval) !== was.interval) return true;
  if (form.frequency !== 'WEEKLY') return false;
  const days = (list: readonly string[]) => [...list].sort().join();
  return days(selectedWeekdays(form)) !== days(was.weekdays ?? []);
}

// The stored rule as shared's schedule rules read it: lower-case frequency, weekdays as a bitmask.
function sharedRule(repeat: NonNullable<StoredAppointment['repeat']>) {
  const days = (repeat.weekdays ?? []).map((day) =>
    WEEKDAYS.findIndex((entry) => entry.value === day),
  );
  const rule: SharedRepeatRule = {
    frequency: repeat.frequency.toLowerCase() as SharedRepeatRule['frequency'],
    interval: repeat.interval,
    weekdays: repeat.frequency === 'WEEKLY' ? weekdaysToMask(days) : null,
    endsOn: repeat.endsOn ?? null,
    occurrenceCount: repeat.occurrenceCount ?? null,
  };
  return rule;
}

// What a save of an existing appointment is built from, besides the form.
export type EditContext = {
  stored: StoredAppointment;
  // True when today's visit of this appointment already has an outcome or summary.
  todayLogged: boolean;
  // The date the user chose in the sheet; null while it is still the opening value.
  pickedDate: string | null;
};

// The form as the API takes it, or null while it cannot be sent (no title, an interval, count or
// date that is not usable). Text rules are the server's. When editing, the start and the total
// count come from shared's `editAppointmentSchedule`, the same input going to the dry run and to
// the save, so the live line and the save agree.
export function toAppointmentInput(
  form: AppointmentForm,
  today: string,
  edit?: EditContext,
): AppointmentInput | null {
  if (!hasValidTitle(form.title)) return null;
  const base = {
    title: form.title.trim(),
    providerName: form.providerName.trim(),
    modality: form.modality,
    timeOfDay: form.time,
    location: form.location.trim(),
    notes: form.notes.trim() ? form.notes.trim() : null,
  };

  if (form.frequency === 'NEVER') {
    if (!edit) return { ...base, scheduleFrom: form.date, repeat: null };
    const scheduled = schedule(form, today, edit, null, null);
    return scheduled
      ? { ...base, scheduleFrom: scheduled.scheduleFrom, repeat: null }
      : null;
  }

  const interval = Number(form.interval);
  if (!Number.isInteger(interval) || interval < 1 || interval > MAX_INTERVAL)
    return null;
  const count = Number(form.count);
  if (
    form.endType === 'COUNT' &&
    (!Number.isInteger(count) || count < 1 || count > MAX_COUNT)
  )
    return null;
  const shownCount = form.endType === 'COUNT' ? count : null;
  const endsOn = form.endType === 'DATE' ? form.endsOn : null;

  const scheduled = edit
    ? schedule(form, today, edit, shownCount, endsOn)
    : { scheduleFrom: form.date, occurrenceCount: shownCount, endsOn };
  if (!scheduled) return null;
  return {
    ...base,
    scheduleFrom: scheduled.scheduleFrom,
    repeat: {
      frequency: form.frequency,
      interval,
      weekdays: form.frequency === 'WEEKLY' ? selectedWeekdays(form) : null,
      endsOn: scheduled.endsOn,
      occurrenceCount: scheduled.occurrenceCount,
    },
  };
}

function futureOneOffDate(stored: StoredAppointment, today: string) {
  return stored.repeat === null && stored.date > today ? stored.date : null;
}

function schedule(
  form: AppointmentForm,
  today: string,
  edit: EditContext,
  shownCount: number | null,
  endsOn: string | null,
) {
  const { stored } = edit;
  try {
    return editAppointmentSchedule({
      storedScheduleFrom: stored.scheduleFrom,
      storedRule: stored.repeat ? sharedRule(stored.repeat) : null,
      nextVisit: stored.date,
      today,
      todayLogged: edit.todayLogged,
      // A one-off has no anchor to keep: its date is the form's. A one-off that is made to repeat
      // keeps its future visit's date as the first occurrence (alsli-lite-docs#56) rather than
      // restarting today; "changes start today" applies to a series whose repeat changes.
      pickedDate:
        form.frequency === 'NEVER'
          ? form.date
          : (edit.pickedDate ?? futureOneOffDate(stored, today)),
      repeatChanged: repeatChanged(form, stored),
      shownCount,
      endsOn,
    });
  } catch {
    return null;
  }
}
