// The Journal's GraphQL documents, in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

export const GET_CALENDAR_STRIP = graphql(`
  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {
    calendarStrip: journalEntriesInRange(from: $from, to: $to) {
      entryDate
      overallFeeling
    }
  }
`);

export const GET_DAY_VIEW = graphql(`
  query JournalScreen_DayView($date: Date!) {
    dayView: journalDayView(date: $date) {
      journalEntry {
        id
        overallFeeling
        notes
      }
      medications {
        id
        medication {
          id
          name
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
      appointments {
        id
        timeOfDay
        appointment {
          id
          title
        }
      }
    }
  }
`);

export const SAVE_DAY_FEELING = graphql(`
  mutation SaveJournalEntry($input: SaveJournalEntryInput!) {
    saveJournalEntry(input: $input) {
      id
      entryDate
      overallFeeling
      notes
      createdAt
      updatedAt
    }
  }
`);
