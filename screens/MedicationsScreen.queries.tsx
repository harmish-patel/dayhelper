// The GraphQL documents for MedicationsScreen, kept apart from the component so the screen and its test
// import the same definitions (a copy in the test would drift). The file is .tsx on purpose:
// codegen.ts only scans `**/*.tsx`, so a .ts file here would be invisible to it.
import { graphql } from '../gql';

export const MEDICATIONS_SCREEN_QUERY = graphql(/* GraphQL */ `
  query MedicationsScreen($date: Date!) {
    medicationsForDate(date: $date) {
      medication {
        id
        name
        dosage
        frequencyLabel
        category
        instructions
        refillDate
      }
      doses {
        scheduleTimeId
        timeOfDay
        date
        taken
        takenAt
      }
    }
  }
`);

export const SET_DOSE_TAKEN_MUTATION = graphql(`
  mutation SetDoseTaken($scheduleTimeId: ID!, $date: Date!, $taken: Boolean!) {
    setDoseTaken(scheduleTimeId: $scheduleTimeId, date: $date, taken: $taken) {
      scheduleTimeId
      timeOfDay
      date
      taken
      takenAt
    }
  }
`);
