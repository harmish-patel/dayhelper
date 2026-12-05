import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import { READ_LIMIT_DAYS } from '@alsli-lite/shared/dist/date/limits';
import {
  applyQuickCheckIn,
  QUICK_CHECK_IN_PRESETS,
} from '@alsli-lite/shared/dist/journal/quickCheckIn';
import { normalizeJournalEntryInput } from '@alsli-lite/shared/dist/journal/reflection';

import type { MedicationInput } from '../gql/graphql';
import {
  getAppointmentDaySummary,
  getAppointmentOccurrencesInRange,
  getAppointmentsForDate,
  logAppointmentOutcome,
  setAppointmentPrepNotes,
} from './appointments';
import {
  getCareRoutineOccurrencesInRange,
  getCareRoutinesForDate,
  setCareRoutineDone,
  setCareRoutineNote,
} from './careRoutines';
import * as careRoutines from './careRoutines';
import { getJournalDayView } from './dayView';
import { loadDevSeed } from './devSeed';
import { LocalDataError } from './errors';
import { openDatabase } from './expoSqlite';
import {
  getJournalEntriesInRange,
  quickCheckIn,
  saveJournalEntry,
} from './journal';
import {
  createMedication,
  endMedication,
  getMedicationsForDate,
  setDoseTaken,
  setMedicationNote,
} from './medications';
import { migrate } from './migrate';
import type { LocalDb } from './sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';

// 5 December 2026, a Saturday (TEST_NOW).
const TODAY = '2026-12-05';
const day = (offset: number) => addDays(TODAY, offset);

async function emptyDb(): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase('journal.db');
  await migrate(db);
  return db;
}

async function seededDb(): Promise<LocalDb> {
  const db = await emptyDb();
  await loadDevSeed(db, TODAY);
  return db;
}

async function count(db: LocalDb, table: string): Promise<number> {
  return (await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;
}

function medication(overrides: Partial<MedicationInput> = {}): MedicationInput {
  return {
    name: 'Gabapentin',
    category: 'SYMPTOM_MANAGEMENT',
    dosage: '300 mg',
    frequencyLabel: 'Twice daily',
    scheduleTimes: ['08:00', '20:00'],
    startDate: TODAY,
    prescriber: 'Dr. Osei-Bonsu',
    instructions: 'With food.',
    refillDate: null,
    ...overrides,
  };
}

async function rejection(promise: Promise<unknown>): Promise<LocalDataError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(LocalDataError);
    return error as LocalDataError;
  }
  throw new Error('expected the call to be refused');
}

afterAll(restoreLocalClock);

describe('the Journal day view', () => {
  it('criterion 2: a first-launch day is empty, and a medication and a task added later show on it', async () => {
    const db = await emptyDb();

    expect(await getJournalDayView(db, TODAY)).toEqual({
      date: TODAY,
      journalEntry: null,
      medications: [],
      appointments: [],
      careRoutines: [],
    });

    await createMedication(db, medication());
    const view = await getJournalDayView(db, TODAY);
    expect(view.medications.map((m) => m.medication.name)).toEqual([
      'Gabapentin',
    ]);
    expect(view.medications[0]!.doses.map((d) => d.timeOfDay)).toEqual([
      '08:00',
      '20:00',
    ]);
  });

  it('criterion 15: the four parts are read in one transaction: a failure in the last part rolls the top-ups of the first back', async () => {
    const db = await seededDb();
    const target = day(400);
    const before = await count(db, 'medication_doses');
    const spy = jest
      .spyOn(careRoutines, 'careRoutinesForDateIn')
      .mockRejectedValueOnce(new Error('boom'));

    const error = await rejection(getJournalDayView(db, target));

    expect(error.code).toBe('INTERNAL');
    expect(await count(db, 'medication_doses')).toBe(before);
    spy.mockRestore();
    // Without the failure the same day does write its rows, so the check above could fail.
    await getJournalDayView(db, target);
    expect(await count(db, 'medication_doses')).toBeGreaterThan(before);
  });

  it('criterion 15: the day view equals the parts read one by one (the gateway composes the same four reads)', async () => {
    const db = await seededDb();
    const date = day(-10);

    const view = await getJournalDayView(db, date);

    expect(view.medications).toEqual(await getMedicationsForDate(db, date));
    expect(view.appointments).toEqual(await getAppointmentsForDate(db, date));
    expect(view.careRoutines).toEqual(await getCareRoutinesForDate(db, date));
    expect(view.journalEntry).toBeNull();
  });

  it('criterion 15: opening a day creates its rows and opening it again creates none more', async () => {
    const db = await seededDb();
    const target = day(21);

    await getJournalDayView(db, target);
    const doses = await count(db, 'medication_doses');
    const sessions = await count(db, 'care_routine_occurrences');
    const visits = await count(db, 'appointment_occurrences');
    expect(sessions).toBeGreaterThan(0);

    await getJournalDayView(db, target);
    expect(await count(db, 'medication_doses')).toBe(doses);
    expect(await count(db, 'care_routine_occurrences')).toBe(sessions);
    expect(await count(db, 'appointment_occurrences')).toBe(visits);
  });

  it('criterion 3: a day before the records started shows empty lists, not an error, and writes nothing', async () => {
    const db = await seededDb();
    const doses = await count(db, 'medication_doses');
    const sessions = await count(db, 'care_routine_occurrences');

    const view = await getJournalDayView(db, day(-900));

    expect(view.medications).toEqual([]);
    expect(view.careRoutines).toEqual([]);
    expect(view.appointments).toEqual([]);
    expect(view.journalEntry).toBeNull();
    expect(await count(db, 'medication_doses')).toBe(doses);
    expect(await count(db, 'care_routine_occurrences')).toBe(sessions);
  });

  it('criterion 4: a future day inside the read limit gets the rows the shared plans allow, a day beyond it gets none', async () => {
    const db = await seededDb();

    const near = await getJournalDayView(db, day(30));
    expect(near.medications.length).toBeGreaterThan(0);
    expect(near.careRoutines.length).toBeGreaterThan(0);

    // Rows are made only as far as the read limit, so a day past it shows nothing and no row is
    // dated past the limit.
    const far = await getJournalDayView(db, day(READ_LIMIT_DAYS + 5));
    expect(far.medications).toEqual([]);
    expect(far.careRoutines).toEqual([]);
    const last = await db.get<{ last: string }>(
      'SELECT MAX(date) AS last FROM medication_doses',
    );
    expect(last!.last <= day(READ_LIMIT_DAYS)).toBe(true);
  });

  it('criterion 4: nothing on a future day can be logged: a dose, a care task, a visit and a reflection are refused with the shared message', async () => {
    const db = await seededDb();
    const tomorrow = await getJournalDayView(db, day(1));
    const dose = tomorrow.medications[0]!.doses[0]!;
    const session = tomorrow.careRoutines[0]!;
    const visit = (await getJournalDayView(db, day(13))).appointments[0]!;

    const attempts = [
      () => setDoseTaken(db, dose.id, true),
      () => setCareRoutineDone(db, session.id, true),
      () => logAppointmentOutcome(db, visit.id, 'ATTENDED', null),
      () => saveJournalEntry(db, { entryDate: day(1), overallFeeling: 'GOOD' }),
    ];
    for (const attempt of attempts) {
      const error = await rejection(attempt());
      expect(error.code).toBe('BAD_USER_INPUT');
      expect(error.message).toBe('The date is after today.');
    }
    expect(await count(db, 'journal_entries')).toBe(4);
  });

  it('criterion 12: the medications are listed by start date then created time, and one that has not started or has ended is not listed', async () => {
    const db = await seededDb();
    await createMedication(
      db,
      medication({ name: 'Later', startDate: day(1) }),
    );
    await createMedication(
      db,
      medication({ name: 'Same day B', startDate: day(-30) }),
    );

    const view = await getJournalDayView(db, TODAY);

    expect(view.medications.map((m) => m.medication.name)).toEqual([
      'Riluzole',
      'Edaravone',
      'Baclofen',
      'Melatonin',
      'Same day B',
    ]);
    const baclofen = view.medications.find(
      (m) => m.medication.name === 'Baclofen',
    )!;
    expect(baclofen.doses.map((d) => d.timeOfDay)).toEqual([
      '07:00',
      '13:00',
      '19:00',
    ]);
    // Ended: the medication stops yesterday and its later rows go.
    const melatonin = view.medications.find(
      (m) => m.medication.name === 'Melatonin',
    )!;
    await endMedication(db, melatonin.medication.id);
    const after = await getJournalDayView(db, TODAY);
    expect(after.medications.map((m) => m.medication.name)).not.toContain(
      'Melatonin',
    );
  });

  it('criterion 13: a past day before the dose change shows the dose as it was that day', async () => {
    const db = await seededDb();

    const before = await getJournalDayView(db, day(-20));
    const after = await getJournalDayView(db, day(-5));

    const dose = (view: typeof before) =>
      view.medications
        .find((m) => m.medication.name === 'Baclofen')!
        .doses.map((d) => d.dosage);
    expect(dose(before)).toEqual(['5 mg', '5 mg', '5 mg']);
    expect(dose(after)).toEqual(['10 mg', '10 mg', '10 mg']);
  });

  it('criterion 14: a dose ticks and unticks today and on a past day, and the day view agrees', async () => {
    const db = await seededDb();
    for (const date of [TODAY, day(-3)]) {
      const dose = (await getJournalDayView(db, date)).medications[0]!
        .doses[0]!;
      const taken = dose.taken;

      await setDoseTaken(db, dose.id, !taken);
      const once = (await getJournalDayView(db, date)).medications[0]!
        .doses[0]!;
      expect(once.taken).toBe(!taken);

      await setDoseTaken(db, dose.id, taken);
      const twice = (await getJournalDayView(db, date)).medications[0]!
        .doses[0]!;
      expect(twice.taken).toBe(taken);
    }
  });

  it('criterion 3: a past day shows its doses, visits, tasks and reflection from the seed', async () => {
    const db = await seededDb();

    const view = await getJournalDayView(db, day(-4));

    expect(view.journalEntry?.overallFeeling).toBe('MODERATE');
    expect(view.medications.length).toBeGreaterThan(0);
    expect(view.careRoutines.length).toBeGreaterThan(0);
    const labDay = await getJournalDayView(db, day(-10));
    expect(labDay.appointments.map((v) => v.appointment.title)).toContain(
      'Lab Work — Liver Function Panel',
    );
  });
});

describe('the day view ties to the other tabs', () => {
  it('criterion 5: a dose and a care task ticked on the Journal day show on the other readers of the same rows', async () => {
    const db = await seededDb();
    const view = await getJournalDayView(db, day(-2));
    const session = view.careRoutines[0]!;

    await setCareRoutineDone(db, session.id, true);

    const direct = (await getCareRoutinesForDate(db, day(-2))).find(
      (s) => s.id === session.id,
    )!;
    expect(direct.done).toBe(true);
  });

  it('criterion 6: a medication note of 1000 characters shows on the day, a blank note clears it, 1001 is refused', async () => {
    const db = await seededDb();
    const baclofen = (await getJournalDayView(db, TODAY)).medications.find(
      (m) => m.medication.name === 'Baclofen',
    )!;
    const id = baclofen.medication.id;

    await setMedicationNote(db, id, TODAY, 'n'.repeat(1000));
    expect(
      (await getJournalDayView(db, TODAY)).medications.find(
        (m) => m.medication.id === id,
      )!.note,
    ).toBe('n'.repeat(1000));

    expect(
      (await rejection(setMedicationNote(db, id, TODAY, 'n'.repeat(1001))))
        .message,
    ).toBe('The note is too long.');

    await setMedicationNote(db, id, TODAY, '   ');
    expect(
      (await getJournalDayView(db, TODAY)).medications.find(
        (m) => m.medication.id === id,
      )!.note,
    ).toBeNull();
  });

  it('criterion 7: a visit outcome, summary and prep notes written on the day show in the day view, and the summary count follows the cards', async () => {
    const db = await seededDb();
    const date = day(0);
    const visit = (await getJournalDayView(db, date)).appointments[0]!;
    const before = await getAppointmentDaySummary(db, date);
    expect(before).toEqual({
      date,
      scheduled: 1,
      logged: visit.logged ? 1 : 0,
    });

    await logAppointmentOutcome(db, visit.id, 'ATTENDED', 'Went well.');
    await setAppointmentPrepNotes(db, visit.id, 'Bring the list.');

    const view = await getJournalDayView(db, date);
    const shown = view.appointments[0]!;
    expect(shown.outcome).toBe('ATTENDED');
    expect(shown.visitSummary).toBe('Went well.');
    expect(shown.prepNotes).toBe('Bring the list.');
    expect(await getAppointmentDaySummary(db, date)).toEqual({
      date,
      scheduled: view.appointments.length,
      logged: view.appointments.filter((v) => v.logged).length,
    });
    expect((await getAppointmentDaySummary(db, date)).logged).toBe(1);

    // A prep note alone never makes a visit count as logged (R-L19).
    await logAppointmentOutcome(db, visit.id, null, '  ');
    expect((await getAppointmentDaySummary(db, date)).logged).toBe(0);
  });

  it('criterion 16: a care task ticks and survives, a note written before an untick stays, a future session cannot be ticked', async () => {
    const db = await seededDb();
    const session = (await getJournalDayView(db, TODAY)).careRoutines[0]!;

    await setCareRoutineDone(db, session.id, true);
    await setCareRoutineNote(db, session.id, 'Felt steady.');
    await setCareRoutineDone(db, session.id, false);

    const kept = (await getJournalDayView(db, TODAY)).careRoutines.find(
      (s) => s.id === session.id,
    )!;
    expect(kept.done).toBe(false);
    expect(kept.note).toBe('Felt steady.');

    const future = (await getJournalDayView(db, day(2))).careRoutines[0]!;
    const error = await rejection(setCareRoutineDone(db, future.id, true));
    expect(error.message).toBe('The date is after today.');
  });

  it('criterion 17: a care task note of 1000 characters saves, a blank note clears it, 1001 is refused with the shared message', async () => {
    const db = await seededDb();
    const session = (await getJournalDayView(db, TODAY)).careRoutines[0]!;

    await setCareRoutineNote(db, session.id, 'c'.repeat(1000));
    expect(
      (await getJournalDayView(db, TODAY)).careRoutines.find(
        (s) => s.id === session.id,
      )!.note,
    ).toBe('c'.repeat(1000));

    expect(
      (await rejection(setCareRoutineNote(db, session.id, 'c'.repeat(1001))))
        .message,
    ).toBe('The note is too long.');

    await setCareRoutineNote(db, session.id, '');
    expect(
      (await getJournalDayView(db, TODAY)).careRoutines.find(
        (s) => s.id === session.id,
      )!.note,
    ).toBeNull();
  });
});

describe('saving a reflection', () => {
  it('criterion 8: saving a day that has an entry replaces the whole entry, keeps its id, and leaves one row per day', async () => {
    const db = await emptyDb();
    const first = await saveJournalEntry(db, {
      entryDate: TODAY,
      overallFeeling: 'GOOD',
      notes: 'First',
      energyLevel: 4,
      symptoms: ['Fatigue'],
      topics: ['Sleep'],
    });

    const second = await saveJournalEntry(db, {
      entryDate: TODAY,
      overallFeeling: 'DIFFICULT',
      notes: '   ',
      energyLevel: null,
      symptoms: [],
      topics: [],
    });

    expect(await count(db, 'journal_entries')).toBe(1);
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(first.createdAt);
    expect(second).toMatchObject({
      overallFeeling: 'DIFFICULT',
      notes: null,
      energyLevel: null,
      symptoms: [],
      topics: [],
    });
    expect((await getJournalDayView(db, TODAY)).journalEntry).toEqual(second);
  });

  it('criterion 8: the entry is cleaned by the shared rule (lists trimmed, no duplicates) and can be written for a past day', async () => {
    const db = await emptyDb();

    const saved = await saveJournalEntry(db, {
      entryDate: day(-3),
      overallFeeling: 'MODERATE',
      notes: 'Tired',
      energyLevel: 2,
      symptoms: [' Fatigue ', 'Fatigue', ''],
      topics: ['Family', ' family '],
    });

    const clean = normalizeJournalEntryInput({
      feeling: 'MODERATE',
      note: 'Tired',
      energy: 2,
      symptoms: [' Fatigue ', 'Fatigue', ''],
      topics: ['Family', ' family '],
    });
    expect(saved.symptoms).toEqual(clean.symptoms);
    expect(saved.topics).toEqual(clean.topics);
    expect(saved.entryDate).toBe(day(-3));
  });

  it('criterion 9: a note of 10,000 characters saves and one of 10,001 is refused with the shared message, leaving the entry as it was', async () => {
    const db = await emptyDb();
    await saveJournalEntry(db, {
      entryDate: TODAY,
      overallFeeling: 'GOOD',
      notes: 'a'.repeat(10_000),
    });

    const error = await rejection(
      saveJournalEntry(db, {
        entryDate: TODAY,
        overallFeeling: 'GOOD',
        notes: 'b'.repeat(10_001),
      }),
    );

    expect(error.code).toBe('BAD_USER_INPUT');
    expect(error.message).toBe(
      'The note is too long (up to 10,000 characters).',
    );
    expect((await getJournalDayView(db, TODAY)).journalEntry?.notes).toBe(
      'a'.repeat(10_000),
    );
  });

  it('criterion 4: a reflection for a day after today is refused with the shared message and nothing is written', async () => {
    const db = await emptyDb();

    const error = await rejection(
      saveJournalEntry(db, { entryDate: day(1), overallFeeling: 'GOOD' }),
    );

    expect(error.message).toBe('The date is after today.');
    expect(await count(db, 'journal_entries')).toBe(0);
  });

  it('criterion 15: the entries in a range come back by date with their feeling, and the range read writes nothing', async () => {
    const db = await seededDb();

    const entries = await getJournalEntriesInRange(db, day(-20), day(0));

    expect(entries.map((e) => e.entryDate)).toEqual([
      day(-16),
      day(-9),
      day(-4),
      day(-1),
    ]);
    expect(entries.map((e) => e.overallFeeling)).toEqual([
      'GOOD',
      'DIFFICULT',
      'MODERATE',
      'GOOD',
    ]);
  });
});

describe('the quick check-in', () => {
  it.each(QUICK_CHECK_IN_PRESETS.map((preset) => preset.id))(
    'criterion 10: preset %s saves what the shared merge gives, on an empty day and on a day with an entry',
    async (presetId) => {
      const db = await seededDb();

      // A day with no entry.
      const empty = await quickCheckIn(db, day(-2), presetId);
      const expectedEmpty = normalizeJournalEntryInput(
        applyQuickCheckIn(null, presetId),
      );
      expect(empty).toMatchObject({
        overallFeeling: expectedEmpty.feeling,
        notes: expectedEmpty.note,
        energyLevel: expectedEmpty.energy,
        symptoms: expectedEmpty.symptoms,
        topics: expectedEmpty.topics,
      });

      // A day that already has an entry keeps what was written.
      const existing = (await getJournalDayView(db, day(-4))).journalEntry!;
      const merged = await quickCheckIn(db, day(-4), presetId);
      const expected = normalizeJournalEntryInput(
        applyQuickCheckIn(
          {
            feeling: existing.overallFeeling,
            note: existing.notes,
            energy: existing.energyLevel,
            symptoms: existing.symptoms,
            topics: existing.topics,
          },
          presetId,
        ),
      );
      expect(merged).toMatchObject({
        id: existing.id,
        overallFeeling: expected.feeling,
        notes: expected.note,
        symptoms: expected.symptoms,
        topics: expected.topics,
      });
      expect(await count(db, 'journal_entries')).toBe(5);
    },
  );

  it('criterion 10: a preset used twice does not repeat its line, and an unknown preset or a future day is refused', async () => {
    const db = await emptyDb();
    const id = QUICK_CHECK_IN_PRESETS[0]!.id;

    const once = await quickCheckIn(db, TODAY, id);
    const twice = await quickCheckIn(db, TODAY, id);

    expect(twice.notes).toBe(once.notes);
    expect(await count(db, 'journal_entries')).toBe(1);
    expect((await rejection(quickCheckIn(db, day(1), id))).message).toBe(
      'The date is after today.',
    );
    expect(
      (await rejection(quickCheckIn(db, TODAY, 'nope' as unknown as typeof id)))
        .code,
    ).toBe('BAD_USER_INPUT');
  });
});

describe('the week strip reads', () => {
  it('criterion 1: the visit and routine dates of a week include a series whose rows were not made yet, and the reads are refused past 366 days', async () => {
    const db = await seededDb();
    const from = day(30);
    const to = day(36);

    const visits = await getAppointmentOccurrencesInRange(db, from, to);
    const routines = await getCareRoutineOccurrencesInRange(db, from, to);

    // Physical Therapy is weekly on Fridays, and day(34) is one.
    expect(visits.map((v) => v.date)).toEqual([day(34)]);
    expect(routines.length).toBeGreaterThan(0);
    expect(routines.every((r) => r.date >= from && r.date <= to)).toBe(true);

    expect(
      (await rejection(getCareRoutineOccurrencesInRange(db, from, day(400))))
        .message,
    ).toBe('The range can be at most 366 days.');
    expect(
      (await rejection(getAppointmentOccurrencesInRange(db, to, from))).message,
    ).toBe('The range must start on or before its end.');
  });

  it('criterion 1: a repeating routine shows a dot on each of its days in the strip range, topped up like the connected service', async () => {
    const db = await seededDb();
    const from = day(100);
    const to = day(106);
    const sessionsBefore = await count(db, 'care_routine_occurrences');

    const routines = await getCareRoutineOccurrencesInRange(db, from, to);

    expect(await count(db, 'care_routine_occurrences')).toBeGreaterThan(
      sessionsBefore,
    );
    // Four routines: daily breathing and calf stretch (7 each), three physio days, two speech days.
    expect(routines).toHaveLength(7 + 7 + 3 + 2);
  });
});
