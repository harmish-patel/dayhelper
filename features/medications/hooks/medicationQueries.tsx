// The Medications tab's GraphQL documents, in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

// The prescriptions still active on `activeOn` (today), started earliest first. The service does
// the filtering: a discontinued medication drops out from today on, one that starts later stays
// (R37).
export const MEDICATIONS_LIST_QUERY = graphql(`
  query MedicationsTab_List($activeOn: Date) {
    medications(activeOn: $activeOn) {
      id
      name
      category
      dosage
      frequencyLabel
      scheduleTimes
      startDate
      hasLoggedDose
      instructions
      refillDate
      prescriber
    }
  }
`);

// The dose rows of one day, for the banner's "<taken>/<total> logged today". Only `id` and
// `taken` are selected: a dose ticked in the Journal updates the cached MedicationDose with the
// same id, so the count follows it.
export const MEDICATION_DOSES_FOR_DAY_QUERY = graphql(`
  query MedicationsTab_DosesForDay($date: Date!) {
    medicationsForDate(date: $date) {
      id
      doses {
        id
        taken
      }
    }
  }
`);
