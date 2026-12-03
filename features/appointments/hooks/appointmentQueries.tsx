// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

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
      logged
      appointment {
        id
        title
        notes
        scheduleFrom
        startDate
        visitsRemaining(today: $today)
        repeat {
          frequency
          interval
          weekdays
          endsOn
          occurrenceCount
        }
      }
    }
  }
`);

// Every visit that is already past, newest first, a series giving one row per past date. The
// server decides which visits are past, their order and which "need an outcome log".
export const PAST_APPOINTMENTS_QUERY = graphql(`
  query PastAppointments($today: Date!) {
    pastAppointmentOccurrences(today: $today) {
      id
      date
      timeOfDay
      providerName
      location
      modality
      outcome
      visitSummary
      prepNotes
      logged
      needsOutcome(today: $today)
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

// How many past visits have nothing logged: the banner's "<n> visit needs summary".
export const VISITS_NEEDING_OUTCOME_COUNT_QUERY = graphql(`
  query VisitsNeedingOutcomeCount($today: Date!) {
    visitsNeedingOutcomeCount(today: $today)
  }
`);
