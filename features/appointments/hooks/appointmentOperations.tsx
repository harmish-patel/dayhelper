// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

export const CREATE_APPOINTMENT_MUTATION = graphql(`
  mutation CreateAppointment($today: Date!, $input: AppointmentInput!) {
    createAppointment(today: $today, input: $input) {
      id
      title
      notes
      scheduleFrom
      timeOfDay
      providerName
      location
      modality
    }
  }
`);

// Replaces both logged fields of one visit. Returns the visit with the fields every read of it
// carries, so the cache updates the card wherever it is shown.
export const LOG_APPOINTMENT_OUTCOME_MUTATION = graphql(`
  mutation LogAppointmentOutcome(
    $occurrenceId: ID!
    $today: Date!
    $outcome: VisitOutcome
    $visitSummary: String
  ) {
    logAppointmentOutcome(
      occurrenceId: $occurrenceId
      today: $today
      outcome: $outcome
      visitSummary: $visitSummary
    ) {
      id
      outcome
      visitSummary
      logged
    }
  }
`);

// Sets the prep note of one visit. Returns the visit with its `prepNotes`, so the cache updates
// the card wherever it is shown (Journal and Appointments tab).
export const SET_APPOINTMENT_PREP_NOTES_MUTATION = graphql(`
  mutation SetAppointmentPrepNotes($occurrenceId: ID!, $prepNotes: String) {
    setAppointmentPrepNotes(
      occurrenceId: $occurrenceId
      prepNotes: $prepNotes
    ) {
      id
      prepNotes
    }
  }
`);

export const UPDATE_APPOINTMENT_MUTATION = graphql(`
  mutation UpdateAppointment(
    $id: ID!
    $today: Date!
    $input: AppointmentInput!
  ) {
    updateAppointment(id: $id, today: $today, input: $input) {
      id
      title
      notes
      scheduleFrom
      timeOfDay
      providerName
      location
      modality
    }
  }
`);

// The dry run behind the sheet's live line: the same planner as the save, nothing written. With
// `id` it is the dry run of editing that appointment; without, of adding one.
export const PREVIEW_APPOINTMENT_CHANGE_QUERY = graphql(`
  query PreviewAppointmentChange(
    $id: ID
    $today: Date!
    $input: AppointmentInput!
  ) {
    previewAppointmentChange(id: $id, today: $today, input: $input) {
      firstChangedDate
      backfillFrom
      nextOccurrence
      today {
        date
        timeOfDay
        logged
        change
      }
      prepNotesMoves {
        fromDate
        toDate
      }
    }
  }
`);
