// The Medications tab's GraphQL documents, in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

// Every prescription the service returns, started earliest first (the service sorts them). The
// app shows all of them and does not filter on `endDate`: "active" is a rule that belongs on the
// server side (R37).
export const MEDICATIONS_LIST_QUERY = graphql(`
  query MedicationsTab_List {
    medications {
      id
      name
      category
      dosage
      frequencyLabel
      scheduleTimes
      startDate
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
