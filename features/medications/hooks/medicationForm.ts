import type { MedicationInput } from '../../../shared/types';
import { formatTimeOfDay, parseDoseTimes } from '../../../shared/utils/date';

// What the add sheet holds. Dates are "YYYY-MM-DD", or '' for the refill date (to be scheduled).
export type MedicationForm = {
  name: string;
  schedule: string;
  startDate: string;
  times: string;
  refillDate: string;
  prescriber: string;
  instructions: string;
};

// The schedule label stored for a medicine whose schedule was left empty (the column cannot be empty
// either). Never shown: a schedule is shown only when the person entered one.
export const UNSPECIFIED_FREQUENCY = 'Once daily';

// What older builds stored for an empty prescriber. Not shown either (it is not text the person
// entered); new medicines store no prescriber.
export const LEGACY_DEFAULT_PRESCRIBER = 'Care team';

// The schedule of a medicine as the person entered it, or null when it is the stored placeholder.
export function enteredSchedule(frequencyLabel: string): string | null {
  const text = frequencyLabel.trim();
  return text === '' || text === UNSPECIFIED_FREQUENCY ? null : text;
}

// The prescriber as the person entered it, or null.
export function enteredPrescriber(prescriber?: string | null): string | null {
  const text = prescriber?.trim() ?? '';
  return text === '' || text === LEGACY_DEFAULT_PRESCRIBER ? null : text;
}

// The form as the API takes it, or null while the dose times cannot be read. An empty
// schedule stores a placeholder, because the column cannot be empty; it is never shown. A
// repeated time is sent once.
export function toMedicationInput(
  form: MedicationForm,
): MedicationInput | null {
  const { times, error } = parseDoseTimes(form.times);
  if (error) return null;
  return {
    name: form.name.trim(),
    prescriber: form.prescriber.trim() || null,
    refillDate: form.refillDate || null,
    frequencyLabel: form.schedule.trim() || UNSPECIFIED_FREQUENCY,
    instructions: form.instructions.trim() || null,
    scheduleTimes: times,
    startDate: form.startDate,
  };
}

// A stored medication, as the edit sheet's form starts: dose times read like "7:00 AM, 1:00 PM",
// a refill date or prescriber the medication has none of as ''.
export function formFromMedication(medication: {
  name: string;
  frequencyLabel: string;
  startDate: string;
  scheduleTimes: readonly string[];
  refillDate?: string | null;
  prescriber?: string | null;
  instructions?: string | null;
}): MedicationForm {
  return {
    name: medication.name,
    schedule: enteredSchedule(medication.frequencyLabel) ?? '',
    startDate: medication.startDate,
    times: medication.scheduleTimes.map(formatTimeOfDay).join(', '),
    refillDate: medication.refillDate ?? '',
    prescriber: enteredPrescriber(medication.prescriber) ?? '',
    instructions: medication.instructions ?? '',
  };
}
