// The mutation documents live in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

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

// The dry run behind the add sheet's live line: the same planner as the save, nothing written.
// Only adds are asked about from the app until editing exists (G26), so `id` is not sent.
export const PREVIEW_CARE_ROUTINE_CHANGE_QUERY = graphql(`
  query PreviewCareRoutineChange($today: Date!, $input: CareRoutineInput!) {
    previewCareRoutineChange(today: $today, input: $input) {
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
