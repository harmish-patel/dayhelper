// The mutation document lives in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

export const SET_DOSE_TAKEN_MUTATION = graphql(`
  mutation SetDoseTaken(
    $scheduleTimeId: ID!
    $date: Date!
    $today: Date!
    $taken: Boolean!
  ) {
    setDoseTaken(
      scheduleTimeId: $scheduleTimeId
      date: $date
      today: $today
      taken: $taken
    ) {
      scheduleTimeId
      timeOfDay
      date
      taken
      takenAt
    }
  }
`);
