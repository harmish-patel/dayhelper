// One pure function that plans a medication save: an add, an edit, and the edit's preview. The data
// layer loads the stored rows, calls this, and writes what it returns, so the sheet's preview line
// always equals the save.

import { assertStartDate } from '../date/limits';
import { InvalidInputError, assertPlanDate } from '../date/today';
import {
  planMedicationEdit,
  type DoseEditPlan,
  type ExistingDose,
  type StoredMedication,
} from '../occurrence/occurrencePlan';

/** The form input of a medication save, in camelCase. */
export interface MedicationSaveInput {
  name: string;
  refillDate?: string | null;
  /** The schedule as the person typed it, or null when they left it empty. */
  frequencyLabel: string | null;
  instructions?: string | null;
  /** 'HH:MM' (24 h), any order, no duplicates. */
  scheduleTimes: string[];
  /** 'YYYY-MM-DD'. */
  startDate: string;
}

/** The tidied input that gets stored: trimmed, an empty optional text is null. */
export interface MedicationSaveTemplate {
  name: string;
  refillDate: string | null;
  frequencyLabel: string | null;
  instructions: string | null;
  scheduleTimes: string[];
  startDate: string;
}

export interface MedicationSavePlan {
  /** What to store on the medication row and its schedule times. */
  template: MedicationSaveTemplate;
  /** The dose rows to delete and insert, and the new startDate and generatedThrough. */
  plan: DoseEditPlan;
}

/** An edit's stored side: the medication and its dose rows (only those dated today or later count). */
export interface StoredMedicationSave {
  medication: StoredMedication;
  rows: ExistingDose[];
}

/**
 * Refuses a blank name or schedule label (the same messages the database checks give), after
 * checking that the name is a string and the schedule a string or null (none). Callers that load rows first call this before any
 * database access, so a refusal reads and locks nothing; `planMedicationSave` calls it too.
 */
export function assertMedicationLabels(input: MedicationSaveInput): void {
  if (typeof input?.name !== 'string') {
    throw new InvalidInputError('The name must be text.');
  }
  const schedule = input.frequencyLabel;
  if (schedule !== null && typeof schedule !== 'string') {
    throw new InvalidInputError('The frequencyLabel must be text.');
  }
  if (input.name.trim() === '')
    throw new InvalidInputError('The name must not be blank.');
  if (schedule !== null && schedule.trim() === '') {
    throw new InvalidInputError('The schedule must not be blank.');
  }
}

function optionalText(value?: string | null): string | null {
  return value?.trim() || null;
}

/**
 * Plans an add (`stored` null) or an edit. Trims the text, stores an empty optional text as null,
 * and throws InvalidInputError, in this order, for an implausible `today`, a blank name, a blank
 * schedule label, a start date more than 365 days before today (skipped when an edit leaves the
 * start unchanged), and then every refusal of the edit planner (times, a changed start
 * once there is history). Only stored rows dated today or later are considered. `now` is only for
 * tests.
 */
export function planMedicationSave(args: {
  input: MedicationSaveInput;
  stored: StoredMedicationSave | null;
  today: string;
  /** The phone's date, when `today` is the earlier date a sheet was opened on (assertPlanDate). */
  phoneToday?: string;
  now?: Date;
}): MedicationSavePlan {
  const { input, stored, today, phoneToday = today, now } = args;
  assertPlanDate(today, phoneToday, now);
  assertMedicationLabels(input);
  const template: MedicationSaveTemplate = {
    name: input.name.trim(),
    refillDate: input.refillDate ?? null,
    frequencyLabel: input.frequencyLabel?.trim() ?? null,
    instructions: optionalText(input.instructions),
    scheduleTimes: input.scheduleTimes,
    startDate: input.startDate,
  };

  assertStartDate(
    template.startDate,
    today,
    stored ? { currentStartDate: stored.medication.startDate } : {},
  );

  const plan = planMedicationEdit({
    today,
    stored: stored ? stored.medication : null,
    regimen: {
      startDate: template.startDate,
      times: template.scheduleTimes,
      instructions: template.instructions,
    },
    rows: stored ? stored.rows.filter((row) => row.date >= today) : [],
    phoneToday,
  });
  return { template, plan };
}
