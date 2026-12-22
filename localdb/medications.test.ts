import { addDays } from '../shared/rules/date/calendar';

import { setNowForTests } from './clock';
import type { MedicationInput } from '../shared/types';
import { loadDevSeed } from './devSeed';
import { LocalDataError } from './errors';
import { openDatabase } from './expoSqlite';
import { migrate } from './migrate';
import {
  createMedication,
  deleteMedication,
  endMedication,
  getMedications,
  getMedicationsForDate,
  previewMedicationChange,
  setDoseTaken,
  setMedicationNote,
  updateMedication,
} from './medications';
import type { LocalDb } from './sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
  TEST_NOW,
} from './testing/localDbTestUtils';

// 5 December 2026 (TEST_NOW).
const TODAY = '2026-12-05';
const YESTERDAY = '2026-12-04';
const TOMORROW = '2026-12-06';

async function emptyDb(): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase('medications.db');
  await migrate(db);
  return db;
}

async function seededDb(): Promise<LocalDb> {
  const db = await emptyDb();
  await loadDevSeed(db, TODAY);
  return db;
}

function input(overrides: Partial<MedicationInput> = {}): MedicationInput {
  return {
    name: 'Gabapentin',
    frequencyLabel: 'Twice daily',
    scheduleTimes: ['08:00', '20:00'],
    startDate: TODAY,
    prescriber: 'Dr. Osei-Bonsu',
    instructions: 'With food.',
    refillDate: null,
    ...overrides,
  };
}

async function idOf(db: LocalDb, name: string): Promise<string> {
  return (await db.get<{ id: string }>(
    'SELECT id FROM medications WHERE name = ?',
    [name],
  ))!.id;
}

async function dosesOf(db: LocalDb, medicationId: string, where = '1 = 1') {
  return db.all<{
    id: string;
    date: string;
    time_of_day: string;
    taken_at: string | null;
  }>(
    `SELECT * FROM medication_doses WHERE medication_id = ? AND ${where} ORDER BY date, time_of_day`,
    [medicationId],
  );
}

async function count(db: LocalDb, table: string, where = '1 = 1') {
  return (await db.get<{ n: number }>(
    `SELECT count(*) AS n FROM ${table} WHERE ${where}`,
  ))!.n;
}

async function everything(db: LocalDb) {
  const out: Record<string, unknown[]> = {};
  for (const table of [
    'medications',
    'medication_schedule_times',
    'medication_doses',
    'medication_day_notes',
  ]) {
    out[table] = await db.all(`SELECT * FROM ${table} ORDER BY 1, 2`);
  }
  return out;
}

async function refusal(promise: Promise<unknown>): Promise<LocalDataError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(LocalDataError);
    return error as LocalDataError;
  }
  throw new Error('Expected a LocalDataError, but the call resolved.');
}

// A db whose first matching statement inside a transaction throws.
function failingOn(db: LocalDb, pattern: RegExp): LocalDb {
  const wrap = (tx: LocalDb): LocalDb => ({
    ...tx,
    run: async (sql, params) => {
      if (pattern.test(sql)) throw new Error('disk full');
      return tx.run(sql, params);
    },
  });
  return { ...db, transaction: (fn) => db.transaction((tx) => fn(wrap(tx))) };
}

// Fails the read-back of a saved medication's times (the last statement of a save).
function failingReadBack(db: LocalDb): LocalDb {
  const wrap = (tx: LocalDb): LocalDb => ({
    ...tx,
    all: async (sql, params) => {
      if (/SELECT time_of_day FROM medication_schedule_times/.test(sql))
        throw new Error('read failed');
      return tx.all(sql, params);
    },
  });
  return { ...db, transaction: (fn) => db.transaction((tx) => fn(wrap(tx))) };
}

afterAll(restoreLocalClock);

describe('reading the day (the dev seed)', () => {
  it('criterion 2: today lists the four medications in start-date order, each with its doses by time, and leaves out one that has ended or not started', async () => {
    const db = await seededDb();

    const listed = await getMedications(db, TODAY);
    expect(listed.map((m) => m.name)).toEqual([
      'Riluzole',
      'Edaravone',
      'Baclofen',
      'Melatonin',
    ]);

    const day = await getMedicationsForDate(db, TODAY);
    expect(day.map((d) => d.medication.name)).toEqual([
      'Riluzole',
      'Edaravone',
      'Baclofen',
      'Melatonin',
    ]);
    expect(day.map((d) => d.doses.map((dose) => dose.timeOfDay))).toEqual([
      ['08:00', '20:00'],
      ['09:00'],
      ['07:00', '13:00', '19:00'],
      ['21:30'],
    ]);
    expect(day[0]).toMatchObject({
      id: `${day[0].medication.id}:${TODAY}`,
      date: TODAY,
    });

    // One that ended before today is gone from today's list and from today's doses.
    await endMedication(db, await idOf(db, 'Melatonin'));
    expect((await getMedications(db, TODAY)).map((m) => m.name)).not.toContain(
      'Melatonin',
    );
    expect(
      (await getMedicationsForDate(db, TODAY)).map((d) => d.medication.name),
    ).not.toContain('Melatonin');

    // One that has not started has no doses today (the list keeps it, as the connected app does).
    await createMedication(
      db,
      input({ name: 'Later', startDate: addDays(TODAY, 5) }),
    );
    expect(
      (await getMedicationsForDate(db, TODAY)).map((d) => d.medication.name),
    ).not.toContain('Later');
    expect((await getMedications(db, TODAY)).map((m) => m.name)).toContain(
      'Later',
    );
  });

  it('criterion 11: a day with no rows gets them (top-up), once, in the same read', async () => {
    const db = await emptyDb();
    await createMedication(db, input({ name: 'Daily' }));
    const id = await idOf(db, 'Daily');
    const farDay = addDays(TODAY, 500);
    const before = (await db.get<{ generated_through: string }>(
      'SELECT generated_through FROM medications',
    ))!.generated_through;
    expect(before < farDay).toBe(true);
    expect(await dosesOf(db, id, `date = '${farDay}'`)).toHaveLength(0);

    const day = await getMedicationsForDate(db, farDay);

    expect(day).toHaveLength(1);
    expect(day[0].doses.map((d) => d.timeOfDay)).toEqual(['08:00', '20:00']);
    expect(await dosesOf(db, id, `date = '${farDay}'`)).toHaveLength(2);
    const after = (await db.get<{ generated_through: string }>(
      'SELECT generated_through FROM medications',
    ))!.generated_through;
    expect(after >= farDay).toBe(true);

    // A second read makes no more rows.
    const total = await count(db, 'medication_doses');
    await getMedicationsForDate(db, farDay);
    expect(await count(db, 'medication_doses')).toBe(total);
  });

  it('criterion 11: an impossible date is refused as BAD_USER_INPUT', async () => {
    const db = await emptyDb();
    expect((await refusal(getMedicationsForDate(db, '2026-02-30'))).code).toBe(
      'BAD_USER_INPUT',
    );
  });
});

describe('ticking a dose', () => {
  it('criterion 4: today ticked reads taken, ticked again off reads not taken, and a reopened database agrees', async () => {
    const db = await seededDb();
    const [baclofen] = (await getMedicationsForDate(db, TODAY)).filter(
      (d) => d.medication.name === 'Baclofen',
    );
    const dose = baclofen.doses[0];
    expect(dose.taken).toBe(false);

    expect(await setDoseTaken(db, dose.id, true)).toMatchObject({
      id: dose.id,
      taken: true,
    });
    const reopened = await openDatabase('medications.db');
    const readBack = (await getMedicationsForDate(reopened, TODAY))
      .find((d) => d.medication.name === 'Baclofen')!
      .doses.find((d) => d.id === dose.id)!;
    expect(readBack.taken).toBe(true);
    expect(readBack.takenAt).toBe(new Date(2026, 11, 5, 12).toISOString());

    expect(await setDoseTaken(db, dose.id, false)).toMatchObject({
      taken: false,
      takenAt: null,
    });
    expect(
      (await getMedicationsForDate(await openDatabase('medications.db'), TODAY))
        .find((d) => d.medication.name === 'Baclofen')!
        .doses.find((d) => d.id === dose.id)!.taken,
    ).toBe(false);
  });

  it('criterion 4: a past day takes and untakes a dose too', async () => {
    const db = await seededDb();
    const pastDay = addDays(TODAY, -2);
    const missed = (await getMedicationsForDate(db, pastDay))
      .find((d) => d.medication.name === 'Baclofen')!
      .doses.find((d) => d.timeOfDay === '13:00')!;
    expect(missed.taken).toBe(false);

    expect((await setDoseTaken(db, missed.id, true)).taken).toBe(true);
    expect((await setDoseTaken(db, missed.id, true)).taken).toBe(true);
    expect((await setDoseTaken(db, missed.id, false)).taken).toBe(false);
  });

  it('criterion 4: a dose of a future day is refused with the connected message and nothing changes', async () => {
    const db = await seededDb();
    const tomorrow = (await getMedicationsForDate(db, TOMORROW))[0].doses[0];
    const before = await everything(db);

    const refused = await refusal(setDoseTaken(db, tomorrow.id, true));

    expect(refused.code).toBe('BAD_USER_INPUT');
    expect(refused.message).toBe('The date is after today.');
    expect(await everything(db)).toEqual(before);
  });

  it('criterion 11: a tick writes only taken_at and updated_at of that one row (R-L34, R-L33)', async () => {
    const db = await seededDb();
    const day = await getMedicationsForDate(db, TODAY);
    const dose = day[0].doses[0];
    const before = await everything(db);
    // Later in the day, so `updated_at` has something to say.
    setNowForTests(() => new Date(2026, 11, 5, 18));

    await setDoseTaken(db, dose.id, true);

    const after = await everything(db);
    for (const table of Object.keys(before)) {
      if (table !== 'medication_doses')
        expect(after[table]).toEqual(before[table]);
    }
    const changed = (
      after.medication_doses as Record<string, unknown>[]
    ).filter(
      (row, i) =>
        JSON.stringify(row) !==
        JSON.stringify((before.medication_doses as unknown[])[i]),
    );
    expect(changed).toHaveLength(1);
    const was = (before.medication_doses as Record<string, unknown>[]).find(
      (row) => row.id === dose.id,
    )!;
    const now = changed[0];
    const differing = Object.keys(now).filter((key) => now[key] !== was[key]);
    expect(differing.sort()).toEqual(['taken_at', 'updated_at']);
  });

  it('criterion 11: a malformed or unknown dose id is not found', async () => {
    const db = await seededDb();
    expect((await refusal(setDoseTaken(db, 'nope', true))).code).toBe(
      'NOT_FOUND',
    );
    expect(
      (
        await refusal(
          setDoseTaken(db, '11111111-1111-4111-8111-111111111111', true),
        )
      ).code,
    ).toBe('NOT_FOUND');
  });
});

describe('adding a medication', () => {
  it('criterion 5: the preview line counts the doses the save then adds', async () => {
    const db = await emptyDb();
    const form = input({ startDate: addDays(TODAY, -2) });

    const preview = await previewMedicationChange(db, null, form);
    expect(await count(db, 'medications')).toBe(0);

    expect(preview.today.map((d) => [d.timeOfDay, d.change])).toEqual([
      ['08:00', 'ADDED'],
      ['20:00', 'ADDED'],
    ]);
    expect(preview.backfillFrom).toBe(addDays(TODAY, -2));

    const saved = await createMedication(db, form);
    expect(saved).toMatchObject({
      name: 'Gabapentin',
      scheduleTimes: ['08:00', '20:00'],
      startDate: addDays(TODAY, -2),
      prescriber: 'Dr. Osei-Bonsu',
      instructions: 'With food.',
    });
    expect(await dosesOf(db, saved.id, `date = '${TODAY}'`)).toHaveLength(
      preview.today.length,
    );
    // The days before today were backfilled, not taken.
    const past = await dosesOf(db, saved.id, `date < '${TODAY}'`);
    expect(past).toHaveLength(4);
    expect(past.every((d) => d.taken_at === null)).toBe(true);
    // It shows on today's list with its dose chips.
    const day = await getMedicationsForDate(db, TODAY);
    expect(day[0].doses.map((d) => d.timeOfDay)).toEqual(['08:00', '20:00']);
  });

  it('criterion 6: a blank name, a name of spaces, no time and a start over a year back are refused with the connected messages and nothing is saved', async () => {
    const db = await emptyDb();
    const before = await everything(db);

    const cases: [Partial<MedicationInput>, string][] = [
      [{ name: '' }, 'The name must not be blank.'],
      [{ name: '   ' }, 'The name must not be blank.'],
      [{ scheduleTimes: [] }, ''],
      [
        { startDate: addDays(TODAY, -400) },
        'The start date can be at most one year before today.',
      ],
    ];
    for (const [overrides, message] of cases) {
      const refused = await refusal(createMedication(db, input(overrides)));
      expect(refused.code).toBe('BAD_USER_INPUT');
      if (message) expect(refused.message).toBe(message);
      else expect(refused.message).not.toBe('');
    }
    expect(await everything(db)).toEqual(before);
  });
});

describe('a past day after the instructions change', () => {
  afterEach(() => setNowForTests(() => TEST_NOW));

  it("a past day keeps its own instructions after the medication's instructions were edited", async () => {
    const db = await emptyDb();
    // Added on 3 December, so the 3rd and 4th are real past days by the 5th.
    setNowForTests(() => new Date(2026, 11, 3, 6, 0, 0));
    const added = await createMedication(
      db,
      input({ startDate: '2026-12-03', instructions: 'With food.' }),
    );
    setNowForTests(() => TEST_NOW);

    await updateMedication(
      db,
      added.id,
      input({ startDate: '2026-12-03', instructions: 'Before bed.' }),
    );

    const instructionsOn = async (date: string) =>
      (await getMedicationsForDate(db, date))[0]!.doses.map(
        (dose) => dose.instructions,
      );
    expect(await instructionsOn('2026-12-03')).toEqual([
      'With food.',
      'With food.',
    ]);
    expect(await instructionsOn(YESTERDAY)).toEqual([
      'With food.',
      'With food.',
    ]);
    expect(await instructionsOn(TOMORROW)).toEqual([
      'Before bed.',
      'Before bed.',
    ]);
  });
});

describe('editing a medication (the dev seed)', () => {
  it('criterion 7: the preview states the change; after Save the past and taken doses stay, unticked future doses follow the new times and today never has more than the schedule', async () => {
    const db = await seededDb();
    const id = await idOf(db, 'Baclofen');
    // One dose of today is already taken.
    const todayDose = (await dosesOf(db, id, `date = '${TODAY}'`)).find(
      (d) => d.time_of_day === '07:00',
    )!;
    await setDoseTaken(db, todayDose.id, true);
    const pastBefore = await dosesOf(db, id, `date < '${TODAY}'`);

    const form = input({
      name: 'Baclofen',
      frequencyLabel: 'Three times daily',
      instructions: 'For spasticity. Do not stop suddenly.',
      scheduleTimes: ['07:00', '14:00', '21:00'],
      startDate: (await getMedications(db, TODAY)).find((m) => m.id === id)!
        .startDate,
    });
    const preview = await previewMedicationChange(db, id, form);
    expect(preview.firstChangedDate).toBe(TODAY);
    expect(preview.today.map((d) => [d.timeOfDay, d.change])).toEqual([
      ['07:00', 'KEPT_LOGGED'],
      ['13:00', 'REMOVED'],
      ['14:00', 'ADDED'],
      ['19:00', 'REMOVED'],
      ['21:00', 'ADDED'],
    ]);
    // The preview wrote nothing: not even the top-up it needed.
    expect(await dosesOf(db, id, `date = '${TODAY}'`)).toHaveLength(3);

    await updateMedication(db, id, form);

    expect(await dosesOf(db, id, `date < '${TODAY}'`)).toEqual(pastBefore);
    const today = await dosesOf(db, id, `date = '${TODAY}'`);
    expect(today.length).toBeLessThanOrEqual(3);
    expect(
      today.find((d) => d.time_of_day === '07:00')!.taken_at,
    ).not.toBeNull();
    const tomorrow = await dosesOf(db, id, `date = '${TOMORROW}'`);
    expect(tomorrow.map((d) => d.time_of_day)).toEqual([
      '07:00',
      '14:00',
      '21:00',
    ]);
    expect(tomorrow.every((d) => d.taken_at === null)).toBe(true);
    expect(
      (await getMedications(db, TODAY)).find((m) => m.id === id)!.scheduleTimes,
    ).toEqual(['07:00', '14:00', '21:00']);
  });

  it('criterion 7: the start date cannot change once there is history', async () => {
    const db = await seededDb();
    const id = await idOf(db, 'Baclofen');
    const stored = (await getMedications(db, TODAY)).find((m) => m.id === id)!;
    const before = await everything(db);

    const refused = await refusal(
      updateMedication(
        db,
        id,
        input({
          name: 'Baclofen',
          scheduleTimes: stored.scheduleTimes,
          startDate: addDays(stored.startDate, 1),
        }),
      ),
    );

    expect(refused.code).toBe('BAD_USER_INPUT');
    expect(refused.message).toBe(
      'The start date cannot change once there is history.',
    );
    expect(await everything(db)).toEqual(before);
  });

  it('criterion 11: a malformed or unknown id on edit is not found', async () => {
    const db = await seededDb();
    expect((await refusal(updateMedication(db, 'nope', input()))).code).toBe(
      'NOT_FOUND',
    );
    expect(
      (
        await refusal(
          previewMedicationChange(
            db,
            '11111111-1111-4111-8111-111111111111',
            input(),
          ),
        )
      ).code,
    ).toBe('NOT_FOUND');
  });

  it('criterion 11: a write that fails part way rolls back whole (R-L33)', async () => {
    const db = await seededDb();
    const id = await idOf(db, 'Baclofen');
    const stored = (await getMedications(db, TODAY)).find((m) => m.id === id)!;
    const before = await everything(db);

    await expect(
      updateMedication(
        failingOn(db, /INSERT INTO medication_doses/),
        id,
        input({
          name: 'Baclofen',
          scheduleTimes: ['06:00', '12:00'],
          startDate: stored.startDate,
        }),
      ),
    ).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(await everything(db)).toEqual(before);

    await expect(
      createMedication(failingOn(db, /INSERT INTO medication_doses/), input()),
    ).rejects.toBeInstanceOf(LocalDataError);
    expect(await everything(db)).toEqual(before);
  });
});

describe('a save whose read-back fails', () => {
  it('criterion 9: stores nothing, so a retry cannot store the medication twice', async () => {
    const db = await seededDb();
    const id = await idOf(db, 'Baclofen');
    const stored = (await getMedications(db, TODAY)).find((m) => m.id === id)!;
    const before = await everything(db);

    await expect(
      createMedication(failingReadBack(db), input()),
    ).rejects.toBeInstanceOf(LocalDataError);
    expect(await everything(db)).toEqual(before);

    await expect(
      updateMedication(
        failingReadBack(db),
        id,
        input({
          name: 'Baclofen',
          scheduleTimes: ['06:00', '12:00'],
          startDate: stored.startDate,
        }),
      ),
    ).rejects.toBeInstanceOf(LocalDataError);
    expect(await everything(db)).toEqual(before);

    const saved = await createMedication(db, input());
    expect(
      (await getMedications(db, TODAY)).filter((m) => m.name === 'Gabapentin'),
    ).toHaveLength(1);
    expect(saved.name).toBe('Gabapentin');
  });
});

describe('stopping and removing', () => {
  it('criterion 8: stopping keeps the past days, a dose ticked today, drops the rest from today on, and is not listed tomorrow', async () => {
    const db = await seededDb();
    const id = await idOf(db, 'Baclofen');
    const tickedToday = (await dosesOf(db, id, `date = '${TODAY}'`))[0];
    await setDoseTaken(db, tickedToday.id, true);
    const pastBefore = await dosesOf(db, id, `date < '${TODAY}'`);
    await getMedicationsForDate(db, TOMORROW);

    expect(await endMedication(db, id)).toEqual({ id, endDate: YESTERDAY });

    expect(await dosesOf(db, id, `date < '${TODAY}'`)).toEqual(pastBefore);
    expect(
      (await dosesOf(db, id, `date >= '${TODAY}'`)).map((d) => d.id),
    ).toEqual([tickedToday.id]);
    const names = async (date: string) =>
      (await getMedicationsForDate(db, date)).map((d) => d.medication.name);
    expect(await names(addDays(TODAY, -3))).toContain('Baclofen');
    expect(await names(TODAY)).toContain('Baclofen');
    expect(await names(TOMORROW)).not.toContain('Baclofen');
    expect(
      (await getMedications(db, TOMORROW)).map((m) => m.name),
    ).not.toContain('Baclofen');
  });

  it('criterion 8: one with no past days is removed with its doses; one with history is refused with the connected message', async () => {
    const db = await seededDb();
    const fresh = await createMedication(db, input({ name: 'Fresh' }));
    await setMedicationNote(db, fresh.id, TODAY, 'tolerated');
    expect(
      await count(db, 'medication_doses', `medication_id = '${fresh.id}'`),
    ).toBeGreaterThan(0);

    expect(await deleteMedication(db, fresh.id)).toBe(true);

    expect(await count(db, 'medications', `id = '${fresh.id}'`)).toBe(0);
    expect(
      await count(db, 'medication_doses', `medication_id = '${fresh.id}'`),
    ).toBe(0);
    expect(
      await count(
        db,
        'medication_schedule_times',
        `medication_id = '${fresh.id}'`,
      ),
    ).toBe(0);
    expect(
      await count(db, 'medication_day_notes', `medication_id = '${fresh.id}'`),
    ).toBe(0);

    const before = await everything(db);
    const refused = await refusal(
      deleteMedication(db, await idOf(db, 'Baclofen')),
    );
    expect(refused.code).toBe('BAD_USER_INPUT');
    expect(refused.message).toBe(
      'A medication that has already started cannot be removed.',
    );
    expect(await everything(db)).toEqual(before);
  });

  it('criterion 11: removing an unknown or malformed id gives false, stopping one is not found', async () => {
    const db = await seededDb();
    expect(await deleteMedication(db, 'nope')).toBe(false);
    expect(
      await deleteMedication(db, '11111111-1111-4111-8111-111111111111'),
    ).toBe(false);
    expect((await refusal(endMedication(db, 'nope'))).code).toBe('NOT_FOUND');
  });

  it('criterion 11: a medication with no history cannot be ended (it is removed instead)', async () => {
    const db = await emptyDb();
    const fresh = await createMedication(db, input());
    const refused = await refusal(endMedication(db, fresh.id));
    expect(refused.code).toBe('BAD_USER_INPUT');
    expect(refused.message).toBe(
      'This has no history, so it is removed, not ended.',
    );
  });
});

describe('the day note', () => {
  it('criterion 11: a note writes only the note row (R-L16), a blank one clears it, and a later day is refused', async () => {
    const db = await seededDb();
    const id = await idOf(db, 'Baclofen');
    const before = await everything(db);

    expect(await setMedicationNote(db, id, TODAY, '  slept well  ')).toEqual({
      id: `${id}:${TODAY}`,
      note: 'slept well',
    });

    const after = await everything(db);
    for (const table of Object.keys(before)) {
      if (table !== 'medication_day_notes') {
        expect(after[table]).toEqual(before[table]);
      }
    }
    expect(
      (await getMedicationsForDate(db, TODAY)).find(
        (d) => d.medication.id === id,
      )!.note,
    ).toBe('slept well');

    expect(await setMedicationNote(db, id, TODAY, '   ')).toEqual({
      id: `${id}:${TODAY}`,
      note: null,
    });
    expect(await count(db, 'medication_day_notes', `date = '${TODAY}'`)).toBe(
      0,
    );

    const refused = await refusal(setMedicationNote(db, id, TOMORROW, 'x'));
    expect(refused.code).toBe('BAD_USER_INPUT');
    expect(refused.message).toBe('The date is after today.');
    expect(
      (await refusal(setMedicationNote(db, id, TODAY, 'x'.repeat(1001))))
        .message,
    ).toBe('The note is too long.');
    expect(
      (
        await refusal(
          setMedicationNote(
            db,
            '11111111-1111-4111-8111-111111111111',
            TODAY,
            'x',
          ),
        )
      ).code,
    ).toBe('NOT_FOUND');
    expect(
      (await refusal(setMedicationNote(db, 'nope', TODAY, 'x'))).code,
    ).toBe('NOT_FOUND');
  });
});
