// Pure functions that plan an appointment save and a care routine save: an add, an edit, and the
// edit's preview (alsli-lite-docs#71, R37, R-L6, R-L7, R-L9, R-L10, R-L14). The connected service
// and the local data layer both load the stored rows, call these, and write what they return, so
// they make the same changes and the sheet's preview line always equals the save.

import { assertStartDate } from '../date/limits';
import { InvalidInputError, assertPlausibleToday } from '../date/today';
import { normalizeCareRoutineInput } from './careRoutineInput';
import {
  hasHistory,
  planAppointmentEdit,
  planCareRoutineEdit,
  type ExistingSession,
  type ExistingVisit,
  type SessionEditPlan,
  type StoredSchedule,
  type VisitEditPlan,
} from './occurrencePlan';
import {
  weekdaysToMask,
  type RepeatFrequency,
  type RepeatRule,
} from './recurrence';

// A week has seven days; a longer list is a malformed request, and rejecting it keeps the work
// below proportional to a constant, not to what a client sends.
const MAX_WEEKDAYS = 7;

/** The form's repeat input: the weekdays are a list (0 = Sunday), not yet the stored mask. */
export interface RepeatInput {
  frequency: RepeatFrequency;
  interval: number;
  weekdays?: number[] | null;
  endsOn?: string | null;
  occurrenceCount?: number | null;
}

/** A template's stored repeat columns, camelCase (the same in Postgres and SQLite). */
export interface StoredRepeat {
  frequency: RepeatFrequency | null;
  interval: number | null;
  weekdays: number | null;
  endsOn: string | null;
  occurrenceCount: number | null;
}

/** The form input of an appointment save; the same fields as the GraphQL AppointmentInput. */
export interface AppointmentSaveInput {
  title: string;
  notes?: string | null;
  /** 'YYYY-MM-DD' */
  scheduleFrom: string;
  /** 'HH:MM' */
  timeOfDay: string;
  providerName: string;
  location: string;
  /** 'in_person' | 'telehealth' */
  modality: string;
  /** null or absent = a one-off. */
  repeat?: RepeatInput | null;
}

/** The form input of a care routine save; the same fields as the GraphQL CareRoutineInput. */
export interface CareRoutineSaveInput {
  title: string;
  category: string;
  scheduleFrom: string;
  timeOfDay: string;
  durationMinutes?: number | null;
  instructions?: string | null;
  /** Required; a routine's repeat has no end or count of its own. */
  repeat: RepeatInput;
}

/** An appointment edit's stored side: the template and its visits (only those dated today or later count). */
export interface StoredAppointmentSave {
  appointment: StoredSchedule;
  rows: ExistingVisit[];
}

/** A routine edit's stored side: the template and its sessions (only those dated today or later count). */
export interface StoredCareRoutineSave {
  routine: StoredSchedule;
  rows: ExistingSession[];
}

export interface AppointmentSavePlan {
  /** plan.rule, plan.startDate, plan.scheduleFrom and plan.generatedThrough are what gets stored. */
  plan: VisitEditPlan;
}

export interface CareRoutineSavePlan<
  T extends CareRoutineSaveInput = CareRoutineSaveInput,
> {
  /** The tidied input: trimmed title, blank instructions null; other fields keep the caller's types. */
  template: ReturnType<typeof normalizeCareRoutineInput<T>>;
  plan: SessionEditPlan;
}

/** A template's stored repeat columns as the shared rule; null = one-off. */
export function ruleOf(stored: StoredRepeat): RepeatRule | null {
  if (stored.frequency === null || stored.interval === null) return null;
  return {
    frequency: stored.frequency,
    interval: stored.interval,
    weekdays: stored.weekdays,
    endsOn: stored.endsOn,
    occurrenceCount: stored.occurrenceCount,
  };
}

/** The form's repeat input as the shared rule (weekdays become a mask); null = no repeat. */
export function repeatRuleOf(
  repeat: RepeatInput | null | undefined,
): RepeatRule | null {
  if (!repeat) return null;
  const days = repeat.weekdays ?? [];
  if (days.length > MAX_WEEKDAYS) {
    throw new InvalidInputError(
      'A repeat rule can name at most seven weekdays.',
    );
  }
  return {
    frequency: repeat.frequency,
    interval: repeat.interval,
    weekdays: weekdaysToMask(days),
    endsOn: repeat.endsOn ?? null,
    occurrenceCount: repeat.occurrenceCount ?? null,
  };
}

/** A care routine's stored repeat as the shared rule. A routine never has an end or a count. */
export function routineRuleOf(stored: {
  frequency: 'daily' | 'weekly' | 'monthly';
  interval: number;
  weekdays: number | null;
}): RepeatRule {
  return {
    frequency: stored.frequency,
    interval: stored.interval,
    weekdays: stored.weekdays,
    endsOn: null,
    occurrenceCount: null,
  };
}

/**
 * Plans an appointment add (`stored` null) or edit. Throws InvalidInputError, in this order, for an
 * implausible `today`, a start date more than 365 days back (checked on the start the planner will
 * use: the stored one when the template has history, else the form's; skipped for a one-off), more
 * than seven weekdays, every refusal of the shared edit planner, and the same start-date check on
 * the planned start. Only stored rows dated today or later are considered. The text fields are
 * stored as sent. `now` is only for tests.
 */
export function planAppointmentSave(args: {
  input: AppointmentSaveInput;
  stored: StoredAppointmentSave | null;
  today: string;
  now?: Date;
}): AppointmentSavePlan {
  const { input, stored, today, now } = args;
  assertPlausibleToday(today, now);
  const current = stored?.appointment ?? null;
  const options = {
    currentStartDate: current?.startDate ?? null,
    oneOff: input.repeat == null,
  };
  assertStartDate(
    current && hasHistory(current.startDate, today)
      ? current.startDate
      : input.scheduleFrom,
    today,
    options,
  );
  const plan = planAppointmentEdit({
    today,
    stored: current,
    regimen: {
      scheduleFrom: input.scheduleFrom,
      rule: repeatRuleOf(input.repeat),
      timeOfDay: input.timeOfDay,
      providerName: input.providerName,
      location: input.location,
      modality: input.modality,
    },
    rows: stored ? stored.rows.filter((row) => row.date >= today) : [],
  });
  // The planner's start is the stored start with history, else the form's: the date checked above,
  // so this cannot fail today. It is kept so the check holds if the planner's rule changes.
  assertStartDate(plan.startDate, today, options);
  return { plan };
}

/**
 * Plans a care routine add (`stored` null) or edit. Throws InvalidInputError, in this order, for an
 * implausible `today`, a blank title, a missing repeat, a start date more than 365 days back (on the start the planner
 * will use), more than seven weekdays, every refusal of the shared edit planner (which includes a
 * repeat with an end date or a count), and the start-date check on the planned start. Blank
 * instructions become null. Only stored rows dated today or later are considered. `now` is only
 * for tests.
 */
export function planCareRoutineSave<T extends CareRoutineSaveInput>(args: {
  input: T;
  stored: StoredCareRoutineSave | null;
  today: string;
  now?: Date;
}): CareRoutineSavePlan<T> {
  const { input, stored, today, now } = args;
  assertPlausibleToday(today, now);
  const template = normalizeCareRoutineInput(input);
  if (!template.repeat)
    throw new InvalidInputError('A care routine needs a repeat.');
  const current = stored?.routine ?? null;
  const options = { currentStartDate: current?.startDate ?? null };
  assertStartDate(
    current && hasHistory(current.startDate, today)
      ? current.startDate
      : template.scheduleFrom,
    today,
    options,
  );
  const plan = planCareRoutineEdit({
    today,
    stored: current,
    regimen: {
      scheduleFrom: template.scheduleFrom,
      rule: repeatRuleOf(template.repeat)!, // a repeat was checked above
      timeOfDay: template.timeOfDay,
      durationMinutes: template.durationMinutes ?? null,
      instructions: template.instructions,
    },
    rows: stored ? stored.rows.filter((row) => row.date >= today) : [],
  });
  assertStartDate(plan.startDate, today, options);
  return { template, plan };
}
