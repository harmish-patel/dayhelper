import * as appointmentData from '../appointments';
import * as routineData from '../careRoutines';
import * as dayData from '../dayView';
import * as journalData from '../journal';
import * as medicationData from '../medications';
import { fake } from './localDbTestUtils';

// What the Journal reads and writes, held in memory and faked at the data layer's functions, for
// screen tests that need exact rows on a day. A write changes what the next read returns, as the
// real one does. Every fake is returned, so a test can check what was sent or make it fail.
type Row = any;

export type FakeDay = {
  journalEntry: Row;
  medications: Row[];
  appointments: Row[];
  careRoutines: Row[];
};

export type FakeStrip = {
  entries?: Row[];
  visits?: Row[];
  routines?: Row[];
};

export const emptyDay = (): FakeDay => ({
  journalEntry: null,
  medications: [],
  appointments: [],
  careRoutines: [],
});

// The data layer stores a trimmed note, and none for a blank one.
const tidy = (note: string | null) => note?.trim() || null;

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export function fakeJournal(
  days: Record<string, FakeDay>,
  strip: FakeStrip = {},
) {
  const all = <T>(pick: (day: FakeDay) => T[]) =>
    Object.values(days).flatMap(pick);
  const visit = (id: string) =>
    all((day) => day.appointments).find((row) => row.id === id);
  const session = (id: string) =>
    all((day) => day.careRoutines).find((row) => row.id === id);

  return {
    days,
    getDay: fake(dayData, 'getJournalDayView', async (_db, date: string) => {
      const day = days[date];
      if (!day) throw new Error(`No fake day for ${date}`);
      return copy({ date, ...day });
    }),
    getEntries: fake(journalData, 'getJournalEntriesInRange', async () =>
      copy(strip.entries ?? []),
    ),
    getVisits: fake(
      appointmentData,
      'getAppointmentOccurrencesInRange',
      async () => copy(strip.visits ?? []),
    ),
    getRoutines: fake(
      routineData,
      'getCareRoutineOccurrencesInRange',
      async () => copy(strip.routines ?? []),
    ),
    saveEntry: fake(
      journalData,
      'saveJournalEntry',
      async (_db, { entryDate, ...entry }) => {
        days[entryDate].journalEntry = { id: `e-${entryDate}`, ...entry };
      },
    ),
    setDoseTaken: fake(
      medicationData,
      'setDoseTaken',
      async (_db, id: string, taken: boolean) => {
        const dose = all((day) => day.medications)
          .flatMap((medication) => medication.doses)
          .find((row) => row.id === id);
        dose.taken = taken;
      },
    ),
    setMedicationNote: fake(
      medicationData,
      'setMedicationNote',
      async (_db, id: string, date: string, note: string | null) => {
        const medication = days[date].medications.find(
          (row) => row.medication.id === id,
        );
        medication.note = tidy(note);
      },
    ),
    setRoutineDone: fake(
      routineData,
      'setCareRoutineDone',
      async (_db, id: string, done: boolean) => {
        session(id).done = done;
      },
    ),
    setRoutineNote: fake(
      routineData,
      'setCareRoutineNote',
      async (_db, id: string, note: string | null) => {
        session(id).note = tidy(note);
      },
    ),
    logOutcome: fake(
      appointmentData,
      'logAppointmentOutcome',
      async (_db, id: string, outcome: string | null, summary: string) => {
        Object.assign(visit(id), {
          outcome,
          visitSummary: summary,
          logged: outcome !== null || Boolean(summary?.trim()),
        });
      },
    ),
    setPrepNotes: fake(
      appointmentData,
      'setAppointmentPrepNotes',
      async (_db, id: string, prepNotes: string) => {
        visit(id).prepNotes = prepNotes;
      },
    ),
  };
}
