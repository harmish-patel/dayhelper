import { addDays } from '@alsli-lite/shared/dist/date/calendar';

import type {
  AppointmentInput,
  CareRoutineInput,
  MedicationInput,
} from '../gql/graphql';
import {
  createAppointment,
  getPastAppointmentOccurrences,
  getUpcomingAppointments,
  logAppointmentOutcome,
} from './appointments';
import { setNowForTests } from './clock';
import {
  createCareRoutine,
  deleteCareRoutine,
  endCareRoutine,
  getCareRoutines,
  getCareRoutinesForDate,
  setCareRoutineDone,
  setCareRoutineNote,
} from './careRoutines';
import { getJournalDayView } from './dayView';
import { LocalDataError } from './errors';
import { openDatabase } from './expoSqlite';
import { saveJournalEntry } from './journal';
import { migrate } from './migrate';
import {
  createMedication,
  deleteMedication,
  endMedication,
  getMedications,
  getMedicationsForDate,
  setDoseTaken,
} from './medications';
import type { LocalDb } from './sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';

// alsli-lite-docs#109 (R1). The data layer reads "today" from the phone clock (`localToday()`), so
// a time zone move and a clock set-back both reach it as a different local date. A real zone change
// cannot happen inside a Jest file (process.env.TZ is a copy), so a zone move is modelled by moving
// the clock to an instant whose local date is the next or previous day; the pre-push hook runs this
// file under UTC, America/Chicago and Pacific/Auckland for the real zone differences. Instants are
// built from local components so every run lands on the same local date.
const at = (y: number, m: number, d: number, h = 12, min = 0) =>
  new Date(y, m - 1, d, h, min, 0);
const clockAt = (date: Date) => setNowForTests(() => date);

const TODAY = '2026-12-05';
const day = (offset: number) => addDays(TODAY, offset);
const NOON = at(2026, 12, 5);

async function emptyDb(): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase('clockChange.db');
  await migrate(db);
  return db;
}

function medication(overrides: Partial<MedicationInput> = {}): MedicationInput {
  return {
    name: 'Riluzole',
    category: 'SYMPTOM_MANAGEMENT',
    dosage: '50 mg',
    frequencyLabel: 'Twice daily',
    scheduleTimes: ['08:00', '20:00'],
    startDate: TODAY,
    prescriber: null,
    instructions: null,
    refillDate: null,
    ...overrides,
  };
}

function routine(overrides: Partial<CareRoutineInput> = {}): CareRoutineInput {
  return {
    title: 'Evening stretch',
    category: 'MOBILITY',
    scheduleFrom: TODAY,
    timeOfDay: '19:00',
    durationMinutes: 10,
    instructions: null,
    repeat: { frequency: 'DAILY', interval: 1 },
    ...overrides,
  };
}

function appointment(
  overrides: Partial<AppointmentInput> = {},
): AppointmentInput {
  return {
    title: 'Neurology follow-up',
    notes: null,
    scheduleFrom: TODAY,
    timeOfDay: '10:00',
    providerName: 'Dr. Rivera',
    location: 'Clinic',
    modality: 'IN_PERSON',
    repeat: {
      frequency: 'DAILY',
      interval: 1,
      weekdays: [],
      endsOn: null,
      occurrenceCount: null,
    },
    ...overrides,
  };
}

async function rows(db: LocalDb, sql: string) {
  return db.all<Record<string, unknown>>(sql);
}

// The per-slot keys of every stored dose: a duplicate would repeat a key.
async function doseSlots(db: LocalDb) {
  return (
    await rows(
      db,
      'SELECT medication_id, date, time_of_day FROM medication_doses ORDER BY date, time_of_day',
    )
  ).map((r) => `${r.medication_id} ${r.date} ${r.time_of_day}`);
}

const noDuplicates = (keys: string[]) =>
  expect(new Set(keys).size).toBe(keys.length);

afterEach(() => restoreLocalClock());

describe('criterion 1: the time zone moves between two days of logs', () => {
  it('criterion 1: zone moves east: today becomes the next local date and the logged day still shows what was recorded', async () => {
    const db = await emptyDb();
    await createMedication(db, medication());
    await createCareRoutine(db, routine());
    await createAppointment(db, appointment());
    const dayOne = await getJournalDayView(db, TODAY);
    await setDoseTaken(db, dayOne.medications[0]!.doses[0]!.id, true);
    await setCareRoutineDone(db, dayOne.careRoutines[0]!.id, true);
    await saveJournalEntry(db, {
      entryDate: TODAY,
      overallFeeling: 'GOOD',
      notes: 'Day one',
    });
    const before = await doseSlots(db);

    clockAt(at(2026, 12, 6)); // east: the next local date
    const today = await getJournalDayView(db, day(1));
    expect(
      today.medications[0]!.doses.map((d) => `${d.timeOfDay} ${d.taken}`),
    ).toEqual(['08:00 false', '20:00 false']);

    const past = await getJournalDayView(db, TODAY);
    expect(
      past.medications[0]!.doses.map((d) => `${d.timeOfDay} ${d.taken}`),
    ).toEqual(['08:00 true', '20:00 false']);
    expect(past.careRoutines.map((s) => s.done)).toEqual([true]);
    expect(past.journalEntry?.notes).toBe('Day one');
    expect(past.appointments).toHaveLength(1);
    const after = await doseSlots(db);
    expect(after.filter((k) => before.includes(k))).toEqual(before);
    noDuplicates(after);
  });

  it('criterion 1: zone moves west: today becomes the previous local date, logged rows survive and nothing is duplicated', async () => {
    const db = await emptyDb();
    clockAt(at(2026, 12, 6));
    await createMedication(db, medication({ startDate: day(1) }));
    await createCareRoutine(db, routine({ scheduleFrom: day(1) }));
    const first = await getJournalDayView(db, day(1));
    await setDoseTaken(db, first.medications[0]!.doses[1]!.id, true);
    await setCareRoutineDone(db, first.careRoutines[0]!.id, true);
    const before = await doseSlots(db);

    clockAt(NOON); // west: the previous local date
    const view = await getJournalDayView(db, TODAY);
    // The medication starts tomorrow in this zone: no doses today, nothing invented or lost.
    expect(view.medications).toEqual([]);
    const again = await getJournalDayView(db, day(1));
    expect(again.medications[0]!.doses.map((d) => d.taken)).toEqual([
      false,
      true,
    ]);
    expect(again.careRoutines.map((s) => s.done)).toEqual([true]);
    expect(await doseSlots(db)).toEqual(before);
  });

  it('criterion 1: visits stay on their days and the logged outcome is kept when the zone moves', async () => {
    const db = await emptyDb();
    clockAt(at(2026, 12, 3));
    await createAppointment(db, appointment({ scheduleFrom: day(-2) }));
    const first = await getJournalDayView(db, day(-2));
    await logAppointmentOutcome(
      db,
      first.appointments[0]!.id,
      'ATTENDED',
      'Went well',
    );

    clockAt(at(2026, 12, 7)); // east by days of travel
    const past = await getPastAppointmentOccurrences(db);
    const logged = past.find((v) => v.date === day(-2));
    expect(logged?.outcome).toBe('ATTENDED');
    expect(logged?.visitSummary).toBe('Went well');
    expect(new Set(past.map((v) => v.date)).size).toBe(past.length);
    const upcoming = await getUpcomingAppointments(db);
    expect(upcoming).toHaveLength(1);
  });
});

describe('criterion 1: daylight saving on a dose time', () => {
  // 02:30 does not exist on spring-forward day in America/Chicago and repeats on fall-back day in
  // Pacific/Auckland-style zones; a dose time is wall-clock text, so it is one row on those days.
  const cases: [string, number, number, number][] = [
    ['Chicago start 2026-03-08', 2026, 3, 8],
    ['Chicago end 2026-11-01', 2026, 11, 1],
    ['Auckland start 2026-09-27', 2026, 9, 27],
    ['Auckland end 2027-04-04', 2027, 4, 4],
  ];

  it.each(cases)(
    'criterion 1: %s: a 02:30 dose is listed once, in order, and ticking ticks that one row',
    async (_name, y, m, d) => {
      const db = await emptyDb();
      const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      clockAt(at(y, m, d - 3 < 1 ? 1 : d - 3));
      await createMedication(
        db,
        medication({
          scheduleTimes: ['00:00', '02:30', '23:30'],
          startDate: addDays(date, -1),
        }),
      );
      clockAt(at(y, m, d));
      const [entry] = await getMedicationsForDate(db, date);
      expect(entry!.doses.map((x) => x.timeOfDay)).toEqual([
        '00:00',
        '02:30',
        '23:30',
      ]);
      const dayBefore = await getMedicationsForDate(db, addDays(date, -1));
      expect(dayBefore[0]!.doses.map((x) => x.timeOfDay)).toEqual([
        '00:00',
        '02:30',
        '23:30',
      ]);

      await setDoseTaken(db, entry!.doses[1]!.id, true);
      const [reread] = await getMedicationsForDate(db, date);
      expect(reread!.doses.map((x) => x.taken)).toEqual([false, true, false]);
      noDuplicates(await doseSlots(db));
    },
  );
});

describe('criterion 1: the clock is set back a day', () => {
  async function seeded() {
    const db = await emptyDb();
    await createMedication(db, medication());
    await createCareRoutine(db, routine());
    await createAppointment(db, appointment());
    const view = await getJournalDayView(db, TODAY);
    await setDoseTaken(db, view.medications[0]!.doses[0]!.id, true);
    await setCareRoutineDone(db, view.careRoutines[0]!.id, true);
    await logAppointmentOutcome(
      db,
      view.appointments[0]!.id,
      'ATTENDED',
      'Done',
    );
    await saveJournalEntry(db, { entryDate: TODAY, overallFeeling: 'GOOD' });
    return db;
  }

  it('criterion 1: set back a day: top-up never removes or regenerates rows, logged state stays, nothing is duplicated', async () => {
    const db = await seeded();
    const before = await doseSlots(db);
    const loggedBefore = await rows(
      db,
      'SELECT id, taken_at FROM medication_doses WHERE taken_at IS NOT NULL',
    );

    clockAt(at(2026, 12, 4));
    // The day before the start: nothing is scheduled there, and reading it again changes nothing.
    const view = await getJournalDayView(db, day(-1));
    expect(view.medications).toEqual([]);
    await getJournalDayView(db, TODAY);
    expect(await getJournalDayView(db, day(-1))).toEqual(view);

    const after = await doseSlots(db);
    expect(after.filter((k) => before.includes(k))).toEqual(before);
    noDuplicates(after);
    expect(
      await rows(
        db,
        'SELECT id, taken_at FROM medication_doses WHERE taken_at IS NOT NULL',
      ),
    ).toEqual(loggedBefore);
    const logged = await getJournalDayView(db, TODAY);
    expect(logged.medications[0]!.doses[0]!.taken).toBe(true);
    expect(logged.careRoutines[0]!.done).toBe(true);
    expect(logged.appointments[0]!.outcome).toBe('ATTENDED');
    expect(logged.journalEntry?.overallFeeling).toBe('GOOD');
  });

  it('criterion 1: set back a day, forward two, and back: the same rows and the same logged state', async () => {
    const db = await seeded();
    const snapshot = async () => ({
      doses: await rows(
        db,
        'SELECT id, date, time_of_day, taken_at FROM medication_doses ORDER BY id',
      ),
      sessions: await rows(
        db,
        'SELECT id, date, done FROM care_routine_occurrences ORDER BY id',
      ),
    });
    const before = await snapshot();
    for (const d of [at(2026, 12, 4), at(2026, 12, 6, 12), at(2026, 12, 4)]) {
      clockAt(d);
      await getJournalDayView(db, TODAY);
    }
    const after = await snapshot();
    const keep = (r: Record<string, unknown>) =>
      before.doses.some((b) => b.id === r.id);
    expect(after.doses.filter(keep)).toEqual(before.doses);
    expect(
      after.sessions.filter((r) => before.sessions.some((b) => b.id === r.id)),
    ).toEqual(before.sessions);
    noDuplicates(await doseSlots(db));
  });

  it('criterion 1: a read after a set-back is not refused by the plausible-today or start-date rules', async () => {
    const db = await seeded();
    clockAt(at(2026, 12, 4));
    await expect(getJournalDayView(db, TODAY)).resolves.toBeDefined();
    await expect(getMedicationsForDate(db, day(-1))).resolves.toBeDefined();
    await expect(getCareRoutinesForDate(db, day(-1))).resolves.toBeDefined();
  });

  it('criterion 2: removing a medication whose dose was ticked is refused after a set-back (shared hasLoggedDose)', async () => {
    const db = await seeded();
    const id = (await db.get<{ id: string }>('SELECT id FROM medications'))!.id;
    clockAt(at(2026, 12, 4)); // the medication now starts "tomorrow"
    let error: unknown;
    try {
      await deleteMedication(db, id);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(LocalDataError);
    expect((error as LocalDataError).message).toBe(
      'A medication with a logged dose cannot be removed.',
    );
    expect(await rows(db, 'SELECT id FROM medications')).toHaveLength(1);
    expect(
      await rows(
        db,
        'SELECT id FROM medication_doses WHERE taken_at IS NOT NULL',
      ),
    ).toHaveLength(1);
  });

  it('criterion 2: removing a care routine with a done session is refused after a set-back (shared assertCareRoutineRemovable)', async () => {
    const db = await seeded();
    const id = (await db.get<{ id: string }>('SELECT id FROM care_routines'))!
      .id;
    clockAt(at(2026, 12, 4));
    let error: unknown;
    try {
      await deleteCareRoutine(db, id);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(LocalDataError);
    expect((error as LocalDataError).code).toBe('BAD_USER_INPUT');
    expect((error as LocalDataError).message).toBe(
      'A care routine with a logged session cannot be removed.',
    );
    expect(await rows(db, 'SELECT id FROM care_routines')).toHaveLength(1);
    expect(
      await rows(db, 'SELECT id FROM care_routine_occurrences WHERE done = 1'),
    ).toHaveLength(1);
  });

  it('criterion 2: removing a care routine with only a noted, not-done session is refused too, and one with no logged session is removed', async () => {
    const db = await emptyDb();
    await createCareRoutine(db, routine());
    const view = await getJournalDayView(db, TODAY);
    const sessionId = view.careRoutines[0]!.id;
    const id = (await db.get<{ id: string }>('SELECT id FROM care_routines'))!
      .id;
    await setCareRoutineNote(db, sessionId, 'Too tired');
    clockAt(at(2026, 12, 4));
    await expect(deleteCareRoutine(db, id)).rejects.toThrow(
      'A care routine with a logged session cannot be removed.',
    );
    clockAt(NOON);
    await setCareRoutineNote(db, sessionId, '');
    clockAt(at(2026, 12, 4));
    await expect(deleteCareRoutine(db, id)).resolves.toBe(true);
    expect(await rows(db, 'SELECT id FROM care_routine_occurrences')).toEqual(
      [],
    );
  });

  it('criterion 2: removing a medication with no ticked dose still works after a set-back', async () => {
    const db = await emptyDb();
    await createMedication(db, medication());
    await getMedicationsForDate(db, TODAY);
    clockAt(at(2026, 12, 4));
    const id = (await db.get<{ id: string }>('SELECT id FROM medications'))!.id;
    await expect(deleteMedication(db, id)).resolves.toBe(true);
    expect(await doseSlots(db)).toEqual([]);
  });

  it('criterion 2: after a set-back a medication with a ticked dose reads hasLoggedDose, is ended (not removed) at start - 1, and keeps the dose', async () => {
    const db = await seeded();
    const id = (await db.get<{ id: string }>('SELECT id FROM medications'))!.id;
    clockAt(at(2026, 12, 4));
    expect((await getMedications(db))[0]!.hasLoggedDose).toBe(true);
    await expect(endMedication(db, id)).resolves.toEqual({
      id,
      endDate: day(-1),
    });
    expect(
      await rows(
        db,
        'SELECT id FROM medication_doses WHERE taken_at IS NOT NULL',
      ),
    ).toHaveLength(1);
    expect(
      (await db.get<{ end_date: string }>('SELECT end_date FROM medications'))!
        .end_date,
    ).toBe(day(-1));
  });

  it('criterion 2: a medication with nothing ticked reads hasLoggedDose false and, after a set-back, is removed rather than ended', async () => {
    const db = await emptyDb();
    await createMedication(db, medication());
    await getMedicationsForDate(db, TODAY);
    clockAt(at(2026, 12, 4));
    const id = (await db.get<{ id: string }>('SELECT id FROM medications'))!.id;
    expect((await getMedications(db))[0]!.hasLoggedDose).toBe(false);
    await expect(endMedication(db, id)).rejects.toBeInstanceOf(LocalDataError);
  });

  it('criterion 2: after a set-back a care routine with a done session reads hasLoggedSession, is ended at start - 1, and keeps the session', async () => {
    const db = await seeded();
    const id = (await db.get<{ id: string }>('SELECT id FROM care_routines'))!
      .id;
    clockAt(at(2026, 12, 4));
    expect((await getCareRoutines(db))[0]!.hasLoggedSession).toBe(true);
    await expect(endCareRoutine(db, id)).resolves.toEqual({
      id,
      endDate: day(-1),
    });
    expect(
      await rows(db, 'SELECT id FROM care_routine_occurrences WHERE done = 1'),
    ).toHaveLength(1);
  });

  it('criterion 2: a routine with no logged session reads hasLoggedSession false', async () => {
    const db = await emptyDb();
    await createCareRoutine(db, routine());
    await getCareRoutinesForDate(db, TODAY);
    expect((await getCareRoutines(db))[0]!.hasLoggedSession).toBe(false);
  });
});
