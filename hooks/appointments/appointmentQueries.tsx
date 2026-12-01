// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

// One row per appointment: its next visit, soonest first. The server decides the order and which
// visits count as upcoming; the app shows the list as it comes.
export const UPCOMING_APPOINTMENTS_QUERY = graphql(`
  query UpcomingAppointments($today: Date!) {
    upcomingAppointments(today: $today) {
      id
      date
      timeOfDay
      providerName
      location
      modality
      prepNotes
      appointment {
        id
        title
        notes
        repeat {
          frequency
        }
      }
    }
  }
`);
