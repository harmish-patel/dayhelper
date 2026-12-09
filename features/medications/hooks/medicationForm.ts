import type { MedicationCategory, MedicationInput } from '../../../gql/graphql';
import { formatTimeOfDay, parseDoseTimes } from '../../../shared/utils/date';

export const CATEGORY_OPTIONS: {
  value: MedicationCategory;
  label: string;
}[] = [
  {
    value: 'DISEASE_MODIFYING',
    label: 'Disease-modifying',
  },
  {
    value: 'SYMPTOM_MANAGEMENT',
    label: 'Symptom management',
  },
  { value: 'SLEEP', label: 'Sleep' },
];

// What the add sheet holds. Dates are "YYYY-MM-DD", or '' for the refill date (to be scheduled).
export type MedicationForm = {
  name: string;
  dosage: string;
  category: MedicationCategory;
  schedule: string;
  startDate: string;
  times: string;
  refillDate: string;
  prescriber: string;
  instructions: string;
};

// The dose stored for a medicine whose dose was left empty: the dose column cannot be empty (shared's
// occurrencePlan rejects a blank dose). It is never shown (issue #142); while SHOW_MEDICATION_DOSE is
// off the sheet has no dose field, so every new medicine stores it.
export const UNSPECIFIED_DOSAGE = 'As directed';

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

// The form as the API takes it, or null while the dose times cannot be read. Empty fields store
// placeholders only where the column cannot be empty (dose, schedule); they are never shown. A
// repeated time is sent once.
export function toMedicationInput(
  form: MedicationForm,
): MedicationInput | null {
  const { times, error } = parseDoseTimes(form.times);
  if (error) return null;
  return {
    name: form.name.trim(),
    category: form.category,
    prescriber: form.prescriber.trim() || null,
    refillDate: form.refillDate || null,
    frequencyLabel: form.schedule.trim() || UNSPECIFIED_FREQUENCY,
    dosage: form.dosage.trim() || UNSPECIFIED_DOSAGE,
    instructions: form.instructions.trim() || null,
    scheduleTimes: times,
    startDate: form.startDate,
  };
}

// A stored medication, as the edit sheet's form starts: dose times read like "7:00 AM, 1:00 PM",
// a refill date or prescriber the medication has none of as ''.
export function formFromMedication(medication: {
  name: string;
  dosage: string;
  category: MedicationCategory;
  frequencyLabel: string;
  startDate: string;
  scheduleTimes: readonly string[];
  refillDate?: string | null;
  prescriber?: string | null;
  instructions?: string | null;
}): MedicationForm {
  return {
    name: medication.name,
    dosage: medication.dosage,
    category: medication.category,
    schedule: enteredSchedule(medication.frequencyLabel) ?? '',
    startDate: medication.startDate,
    times: medication.scheduleTimes.map(formatTimeOfDay).join(', '),
    refillDate: medication.refillDate ?? '',
    prescriber: enteredPrescriber(medication.prescriber) ?? '',
    instructions: medication.instructions ?? '',
  };
}
