// The GraphQL documents for AppointmentsScreen, kept apart from the component so the screen and its test
// import the same definitions (a copy in the test would drift). The file is .tsx on purpose:
// codegen.ts only scans `**/*.tsx`, so a .ts file here would be invisible to it.
import { graphql } from '../gql';

export const GET_APPOINTMENTS_QUERY = graphql(`
  query GetAppointments {
    appointments {
      id
      title
      providerName
      modality
      scheduledAt
      location
      notes
      actionRequired
    }
  }
`);
