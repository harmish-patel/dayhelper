// The mutation document lives in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

// Ticks or unticks one stored dose row. The row carries its own date, so only `today` is sent
// with it (the server refuses a dose dated after `today`). It selects every field the screens
// read from a dose, so the returned row updates the cached one wherever it is shown.
export const SET_DOSE_TAKEN_MUTATION = graphql(`
  mutation SetDoseTaken($doseId: ID!, $today: Date!, $taken: Boolean!) {
    setDoseTaken(doseId: $doseId, today: $today, taken: $taken) {
      id
      date
      timeOfDay
      dosage
      taken
      takenAt
    }
  }
`);
