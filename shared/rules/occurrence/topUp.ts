// Top-up on read as one decision per kind of series (ARCHITECTURE.md §7.1, §8.4 S1; alsli-lite-docs#69).
// Which rows a template is still missing through a date, and how far it is generated afterwards.
// Pure like generation.ts: a service loads the template, calls a plan, inserts `rows` with
// ON CONFLICT DO NOTHING and stores `generatedThrough`; the local app does the same on SQLite.
//
// `today` is the client's. A service validates it first with assertPlausibleToday (or passes
// readToday()); the local app passes its own localToday() and never readToday (§8.1).
// A time is "HH:MM" (Postgres "08:00:00" must be trimmed by the caller).

import {
  DateRange,
  DoseSlot,
  dosesInRange,
  rangeToGenerate,
} from './generation';
import { NewDose, NewSession, NewVisit } from './occurrencePlan';
import { RepeatRule, occurrencesInRange } from './recurrence';

/** What a top-up decides. `null` instead of a plan means nothing to do. */
export interface TopUpPlan<Row> {
  /** Rows still missing, sorted by date then time; never a slot listed in `existing`. */
  rows: Row[];
  /** The dates covered: from = generatedThrough + 1, to = the new generatedThrough. */
  range: DateRange;
  /** What to store as generated_through. Always >= the input, so it never moves backwards. */
  generatedThrough: string;
}

/**
 * The one core: the range to cover, plus the never-backwards rule. null when rows already reach
 * min(through, end date, readLimit(today)); a range with no occurrences is still a plan (rows: [])
 * so the caller stores generatedThrough and does not re-plan the same range on every read.
 */
function topUpRange(
  generatedThrough: string,
  through: string,
  endDate: string | null | undefined,
  today: string,
): { range: DateRange; generatedThrough: string } | null {
  const range = rangeToGenerate(generatedThrough, through, endDate, today);
  if (!range) return null;
  return {
    range,
    generatedThrough: range.to > generatedThrough ? range.to : generatedThrough,
  };
}

export interface DoseTopUpArgs {
  medication: {
    startDate: string;
    endDate?: string | null;
    /** "HH:MM", at least one, distinct. */
    times: string[];
    dosage: string;
    instructions?: string | null;
    generatedThrough: string;
  };
  through: string;
  today: string;
  /** Slots already stored (a ticked dose is never replaced). Optional guard; a time may be "HH:MM" or "HH:MM:SS", a date "YYYY-MM-DD" or an ISO timestamp. */
  existing?: DoseSlot[];
}

/** The dose rows a medication is missing through `through`, copying its current dosage and instructions. */
export function planDoseTopUp(args: DoseTopUpArgs): TopUpPlan<NewDose> | null {
  const { medication, through, today, existing } = args;
  const core = topUpRange(
    medication.generatedThrough,
    through,
    medication.endDate,
    today,
  );
  if (!core) return null;
  // Normalise what the caller stored (Postgres "08:00:00") so the guard matches slots by HH:MM.
  const taken = new Set(
    (existing ?? []).map(
      (s) => `${s.date.slice(0, 10)} ${s.timeOfDay.slice(0, 5)}`,
    ),
  );
  const instructions = medication.instructions ?? null;
  const rows = dosesInRange(
    {
      startDate: medication.startDate,
      endDate: medication.endDate,
      times: medication.times,
    },
    core.range.from,
    core.range.to,
  )
    .filter((slot) => !taken.has(`${slot.date} ${slot.timeOfDay}`))
    .map((slot) => ({ ...slot, dosage: medication.dosage, instructions }));
  return { rows, ...core };
}

export interface CareRoutineTopUpArgs {
  routine: {
    /** Sessions start at scheduleFrom; the routine's start date plays no part (as in the services). */
    scheduleFrom: string;
    /** care_routines.end_date, inclusive; null = open. */
    endDate?: string | null;
    rule: RepeatRule;
    timeOfDay: string;
    durationMinutes: number | null;
    instructions: string | null;
    generatedThrough: string;
  };
  through: string;
  today: string;
  /** Session dates already stored. Optional guard. */
  existing?: string[];
}

/** The session rows a care routine is missing through `through`, filled from its current template. */
export function planCareRoutineTopUp(
  args: CareRoutineTopUpArgs,
): TopUpPlan<NewSession> | null {
  const { routine, through, today, existing } = args;
  const core = topUpRange(
    routine.generatedThrough,
    through,
    routine.endDate,
    today,
  );
  if (!core) return null;
  const taken = new Set(existing ?? []);
  const rows = occurrencesInRange(
    routine.rule,
    routine.scheduleFrom,
    core.range.from,
    core.range.to,
  )
    .filter((date) => !taken.has(date))
    .map((date) => ({
      date,
      timeOfDay: routine.timeOfDay,
      durationMinutes: routine.durationMinutes,
      instructions: routine.instructions,
    }));
  return { rows, ...core };
}

export interface AppointmentTopUpArgs {
  appointment: {
    scheduleFrom: string;
    /** null = a one-off. The end date is the rule's endsOn. */
    rule: RepeatRule | null;
    timeOfDay: string;
    providerName: string;
    location: string;
    modality: string;
    generatedThrough: string;
  };
  through: string;
  today: string;
  /** Visit dates already stored. Optional guard. */
  existing?: string[];
}

/** The visit rows an appointment is missing through `through`; prep notes start empty. */
export function planAppointmentTopUp(
  args: AppointmentTopUpArgs,
): TopUpPlan<NewVisit> | null {
  const { appointment, through, today, existing } = args;
  const core = topUpRange(
    appointment.generatedThrough,
    through,
    appointment.rule?.endsOn,
    today,
  );
  if (!core) return null;
  const taken = new Set(existing ?? []);
  const rows = occurrencesInRange(
    appointment.rule,
    appointment.scheduleFrom,
    core.range.from,
    core.range.to,
  )
    .filter((date) => !taken.has(date))
    .map((date) => ({
      date,
      timeOfDay: appointment.timeOfDay,
      providerName: appointment.providerName,
      location: appointment.location,
      modality: appointment.modality,
      prepNotes: null,
    }));
  return { rows, ...core };
}
