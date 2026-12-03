// The Journal's GraphQL documents, in a .tsx file because codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

export const GET_CALENDAR_STRIP = graphql(`
  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {
    calendarStrip: journalEntriesInRange(from: $from, to: $to) {
      entryDate
      overallFeeling
    }
    stripVisits: appointmentOccurrencesInRange(from: $from, to: $to) {
      id
      date
    }
    stripRoutines: careRoutineOccurrencesInRange(from: $from, to: $to) {
      id
      date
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
        energyLevel
        symptoms
        topics
      }
      medications {
        id
        medication {
          id
          name
        }
        note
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
        providerName
        outcome
        visitSummary
        logged
        prepNotes
        appointment {
          id
          title
          notes
        }
      }
      careRoutines {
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
    appointmentSummary: appointmentDaySummary(date: $date) {
      date
      scheduled
      logged
    }
  }
`);

export const SAVE_DAY_FEELING = graphql(`
  mutation SaveJournalEntry($input: SaveJournalEntryInput!, $today: Date!) {
    saveJournalEntry(input: $input, today: $today) {
      id
      entryDate
      overallFeeling
      notes
      energyLevel
      symptoms
      topics
      createdAt
      updatedAt
    }
  }
`);
