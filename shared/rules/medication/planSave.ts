// One pure function that plans a medication save: an add, an edit, and the edit's preview
// (alsli-lite-docs#70, R37, R-L7, R-L8, R-L14). The connected service and the local data layer both
// load the stored rows, call this, and write what it returns, so they make the same changes and the
// sheet's preview line always equals the save.

import { assertStartDate } from '../date/limits';
import { InvalidInputError, assertPlausibleToday } from '../date/today';
import {
  planMedicationEdit,
  type DoseEditPlan,
  type ExistingDose,
  type StoredMedication,
} from '../occurrence/occurrencePlan';

/** The form input of a medication save, in camelCase; the same fields as the GraphQL MedicationInput. */
export interface MedicationSaveInput {
  name: string;
  category: string;
  prescriber?: string | null;
  refillDate?: string | null;
  frequencyLabel: string;
  dosage: string;
  instructions?: string | null;
  /** 'HH:MM' (24 h), any order, no duplicates. */
  scheduleTimes: string[];
  /** 'YYYY-MM-DD'. */
  startDate: string;
}

/** The tidied input that gets stored: trimmed, an empty optional text is null. */
export interface MedicationSaveTemplate {
  name: string;
  category: string;
  prescriber: string | null;
  refillDate: string | null;
  frequencyLabel: string;
  dosage: string;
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
 * checking that the text fields are strings. Callers that load rows first call this before any
 * database access, so a refusal reads and locks nothing; `planMedicationSave` calls it too.
 */
export function assertMedicationLabels(input: MedicationSaveInput): void {
  for (const field of ['name', 'frequencyLabel', 'dosage'] as const) {
    if (typeof input?.[field] !== 'string') {
      throw new InvalidInputError(`The ${field} must be text.`);
    }
  }
  if (input.name.trim() === '')
    throw new InvalidInputError('The name must not be blank.');
  if (input.frequencyLabel.trim() === '') {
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
 * start unchanged), and then every refusal of the shared edit planner (times, blank dosage, a
 * changed start once there is history). Only stored rows dated today or later are considered.
 * `now` is only for tests.
 */
export function planMedicationSave(args: {
  input: MedicationSaveInput;
  stored: StoredMedicationSave | null;
  today: string;
  now?: Date;
}): MedicationSavePlan {
  const { input, stored, today, now } = args;
  assertPlausibleToday(today, now);
  assertMedicationLabels(input);
  const template: MedicationSaveTemplate = {
    name: input.name.trim(),
    category: input.category,
    prescriber: optionalText(input.prescriber),
    refillDate: input.refillDate ?? null,
    frequencyLabel: input.frequencyLabel.trim(),
    dosage: input.dosage.trim(),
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
      dosage: template.dosage,
      instructions: template.instructions,
    },
    rows: stored ? stored.rows.filter((row) => row.date >= today) : [],
  });
  return { template, plan };
}
