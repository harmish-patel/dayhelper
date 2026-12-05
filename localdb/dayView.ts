import { readJournalEntry, type JournalEntry } from './journal';
import { toLocalDataError } from './errors';
import { appointmentsForDateIn, type AppointmentVisit } from './appointments';
import { careRoutinesForDateIn, type CareRoutineSession } from './careRoutines';
import { medicationsForDateIn, type MedicationForDate } from './medications';
import type { LocalDb } from './sqlite';

// The gateway's composed day (journalDayView): the day's four parts, `date` echoed.
export type JournalDayView = {
  date: string;
  journalEntry: JournalEntry | null;
  medications: MedicationForDate[];
  appointments: AppointmentVisit[];
  careRoutines: CareRoutineSession[];
};

// One day for the Journal, read in ONE transaction (R-L26): each domain tops the day up and reads
// it, then the entry is read. All four parts see the same database state, and a failure in any
// part rolls the top-ups back. Opening a day creates its rows (a future day only as far as the
// shared plans allow), and a day before the records started comes back empty. The top-ups are
// not a write that refreshes readers (store.ts), so a live query reading this does not re-run
// itself.
export async function getJournalDayView(
  db: LocalDb,
  date: string,
): Promise<JournalDayView> {
  try {
    return await db.transaction(async (tx) => {
      const medications = await medicationsForDateIn(tx, date);
      const appointments = await appointmentsForDateIn(tx, date);
      const careRoutines = await careRoutinesForDateIn(tx, date);
      const journalEntry = await readJournalEntry(tx, date);
      return { date, journalEntry, medications, appointments, careRoutines };
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}
