// The add-medication documents, in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

// The dry run behind the sheet's live line: the same planner as the save, nothing written. With
// `id` it is a dry run of editing that medication; without, of adding one.
export const PREVIEW_MEDICATION_CHANGE_QUERY = graphql(`
  query PreviewMedicationChange(
    $today: Date!
    $id: ID
    $input: MedicationInput!
  ) {
    previewMedicationChange(today: $today, id: $id, input: $input) {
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

// The save of the edit sheet: the stored medication comes back with the fields the list reads.
export const UPDATE_MEDICATION_MUTATION = graphql(`
  mutation UpdateMedication($id: ID!, $today: Date!, $input: MedicationInput!) {
    updateMedication(id: $id, today: $today, input: $input) {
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

// "Discontinue": the service ends the medication yesterday and drops today's untaken doses.
export const END_MEDICATION_MUTATION = graphql(`
  mutation EndMedication($id: ID!, $today: Date!) {
    endMedication(id: $id, today: $today) {
      id
      endDate
    }
  }
`);

// "Remove": deletes a medication that has no past days.
export const DELETE_MEDICATION_MUTATION = graphql(`
  mutation DeleteMedication($id: ID!, $today: Date!) {
    deleteMedication(id: $id, today: $today)
  }
`);
