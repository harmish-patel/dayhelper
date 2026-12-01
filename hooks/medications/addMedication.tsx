// The add-medication documents, in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

// The dry run behind the sheet's live line: the same planner as the save, nothing written.
export const PREVIEW_MEDICATION_CHANGE_QUERY = graphql(`
  query PreviewMedicationChange($today: Date!, $input: MedicationInput!) {
    previewMedicationChange(today: $today, input: $input) {
      firstChangedDate
      backfillFrom
      today {
        timeOfDay
        dosage
        taken
        change
      }
    }
  }
`);

// Selects the fields the Medications list reads, so the new card needs no extra request.
export const CREATE_MEDICATION_MUTATION = graphql(`
  mutation CreateMedication($today: Date!, $input: MedicationInput!) {
    createMedication(today: $today, input: $input) {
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

// The profile's physician, the prescriber the sheet starts with.
export const PHYSICIAN_QUERY = graphql(`
  query MedicationsTab_Physician {
    myPatient {
      id
      physicianName
    }
  }
`);
