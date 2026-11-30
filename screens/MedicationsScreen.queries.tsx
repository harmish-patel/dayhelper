// The GraphQL documents for MedicationsScreen, kept apart from the component so the screen and its test
// import the same definitions (a copy in the test would drift). The file is .tsx on purpose:
// codegen.ts only scans `**/*.tsx`, so a .ts file here would be invisible to it.
import { graphql } from '../gql';

export const MEDICATIONS_SCREEN_QUERY = graphql(/* GraphQL */ `
  query MedicationsScreen($date: Date!) {
    medicationsForDate(date: $date) {
      id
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
        id
        date
        timeOfDay
        dosage
        taken
        takenAt
      }
    }
  }
`);
