// The mutation document lives in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

// Sets, replaces or clears the note of one medication on one day. The server refuses a day after
// `today`, and a blank or null `note` clears it. It returns the day's item with only `id` and
// `note`: Apollo merges them into the cached MedicationForDate the Journal shows.
export const SET_MEDICATION_NOTE_MUTATION = graphql(`
  mutation SetMedicationNote(
    $medicationId: ID!
    $date: Date!
    $today: Date!
    $note: String
  ) {
    setMedicationNote(
      medicationId: $medicationId
      date: $date
      today: $today
      note: $note
    ) {
      id
      note
    }
  }
`);
