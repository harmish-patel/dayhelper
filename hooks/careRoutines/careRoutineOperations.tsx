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
