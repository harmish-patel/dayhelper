// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

// The Tasks tab in one request: the active routines (the server orders them), the sessions
// today (a routine with a row today is "Scheduled today": the server's recurrence decides, the
// app only matches ids) and the banner's count, worked out by the server.
export const CARE_ROUTINES_QUERY = graphql(`
  query CareRoutines($today: Date!) {
    careRoutines(activeOn: $today) {
      id
      title
      category
      timeOfDay
      durationMinutes
      instructions
      startDate
      hasLoggedSession
      scheduleFrom
      repeat {
        frequency
        interval
        weekdays
      }
    }
    careRoutinesForDate(date: $today) {
      id
      routine {
        id
      }
    }
    careRoutineDaySummary(date: $today) {
      date
      scheduled
      logged
    }
  }
`);
