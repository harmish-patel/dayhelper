import type { MedicationCategory, MedicationInput } from '../../gql/graphql';
import { parseDoseTimes } from '../../utils/date';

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

// The form as the API takes it, or null while the dose times cannot be read. The defaults of the
// design apply here: an empty dose is "As directed", an empty prescriber "Care team". A repeated
// time is sent once.
export function toMedicationInput(
  form: MedicationForm,
): MedicationInput | null {
  const { times, error } = parseDoseTimes(form.times);
  if (error) return null;
  return {
    name: form.name.trim(),
    category: form.category,
    prescriber: form.prescriber.trim() || 'Care team',
    refillDate: form.refillDate || null,
    frequencyLabel: form.schedule.trim() || 'Once daily',
    dosage: form.dosage.trim() || 'As directed',
    instructions: form.instructions.trim() || null,
    scheduleTimes: times,
    startDate: form.startDate,
  };
}
