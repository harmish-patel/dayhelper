// The mutation documents live in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

// Ticks or unticks one stored session. The row carries its own date, so only `today` is sent with
// it (the server refuses a session dated after `today`). It selects every field the Journal card
// reads from a session, so the returned row updates the cached one.
export const SET_CARE_ROUTINE_DONE_MUTATION = graphql(`
  mutation SetCareRoutineDone(
    $occurrenceId: ID!
    $today: Date!
    $done: Boolean!
  ) {
    setCareRoutineDone(
      occurrenceId: $occurrenceId
      today: $today
      done: $done
    ) {
      id
      date
      timeOfDay
      durationMinutes
      done
      note
      routine {
        id
        title
        category
      }
    }
  }
`);

// Sets, replaces or clears the note of one session. A blank or null `note` clears it; the server
// refuses a session dated after `today`. It returns the same fields as the tick.
export const SET_CARE_ROUTINE_NOTE_MUTATION = graphql(`
  mutation SetCareRoutineNote(
    $occurrenceId: ID!
    $today: Date!
    $note: String
  ) {
    setCareRoutineNote(
      occurrenceId: $occurrenceId
      today: $today
      note: $note
    ) {
      id
      date
      timeOfDay
      durationMinutes
      done
      note
      routine {
        id
        title
        category
      }
    }
  }
`);

// The dry run behind the sheet's live line: the same planner as the save, nothing written. With
// `id` it is the dry run of editing that routine; without, of adding one.
export const PREVIEW_CARE_ROUTINE_CHANGE_QUERY = graphql(`
  query PreviewCareRoutineChange(
    $id: ID
    $today: Date!
    $input: CareRoutineInput!
  ) {
    previewCareRoutineChange(id: $id, today: $today, input: $input) {
      firstChangedDate
      backfillFrom
      nextOccurrence
      today {
        date
        timeOfDay
        logged
        change
      }
    }
  }
`);

// Selects the fields the Tasks tab's cards read, so the new card needs no extra request.
export const CREATE_CARE_ROUTINE_MUTATION = graphql(`
  mutation CreateCareRoutine($today: Date!, $input: CareRoutineInput!) {
    createCareRoutine(today: $today, input: $input) {
      id
      title
      category
      timeOfDay
      durationMinutes
      instructions
      repeat {
        frequency
        interval
        weekdays
      }
    }
  }
`);

// Saves the edit sheet: the full snapshot of an existing routine. Selects what the Tasks tab's
// cards read, so the card updates.
export const UPDATE_CARE_ROUTINE_MUTATION = graphql(`
  mutation UpdateCareRoutine(
    $id: ID!
    $today: Date!
    $input: CareRoutineInput!
  ) {
    updateCareRoutine(id: $id, today: $today, input: $input) {
      id
      title
      category
      timeOfDay
      durationMinutes
      instructions
      startDate
      scheduleFrom
      repeat {
        frequency
        interval
        weekdays
      }
    }
  }
`);

// "End routine": the routine stops from today, past sessions stay.
export const END_CARE_ROUTINE_MUTATION = graphql(`
  mutation EndCareRoutine($id: ID!, $today: Date!) {
    endCareRoutine(id: $id, today: $today) {
      id
      endDate
    }
  }
`);

// "Remove": deletes a routine that has no past sessions. False for an unknown id.
export const DELETE_CARE_ROUTINE_MUTATION = graphql(`
  mutation DeleteCareRoutine($id: ID!) {
    deleteCareRoutine(id: $id)
  }
`);
