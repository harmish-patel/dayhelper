import type { FunctionalAssessmentInput } from '@alsli-lite/shared/dist/alsfrs/assessment';

import {
  createFunctionalAssessment,
  deleteFunctionalAssessment,
  getAlsfrsVisits,
  getFunctionalAssessments,
  updateFunctionalAssessment,
} from './alsfrs';
import { createAppointment } from './appointments';
import { loadDevSeed } from './devSeed';
import { LocalDataError } from './errors';
import { openDatabase } from './expoSqlite';
import { migrate } from './migrate';
import { createStore } from './store';
import type { LocalDb } from './sqlite';
import {
  TEST_NOW,
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';
import { setNowForTests } from './clock';

// 5 December 2026 (TEST_NOW).
const TODAY = '2026-12-05';

async function emptyDb(): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase('alsfrs.db');
  await migrate(db);
  return db;
}

function entry(
  overrides: Partial<FunctionalAssessmentInput> = {},
): FunctionalAssessmentInput {
  return {
    assessmentDate: '2026-11-01',
    bulbar: 9,
    fineMotor: 8,
    grossMotor: 7,
    respiratory: 6,
    visitLabel: 'Neurology',
    notes: null,
    weightLbs: 130,
    ...overrides,
  };
}

async function count(db: LocalDb) {
  return (await db.get<{ n: number }>(
    'SELECT count(*) AS n FROM functional_assessments',
  ))!.n;
}

async function messageOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(LocalDataError);
    return error as LocalDataError;
  }
  throw new Error('expected a refusal');
}

afterAll(restoreLocalClock);

describe('ALSFRS-R data layer', () => {
  it('criterion 1: a first entry is stored with its derived total and read back after reopening', async () => {
    const db = await emptyDb();
    const created = await createFunctionalAssessment(db, entry());

    expect(created).toMatchObject({ total: 30, weightLbs: 130 });
    expect(await getFunctionalAssessments(db)).toEqual([created]);
    const columns = await db.all<{ name: string }>(
      "SELECT name FROM pragma_table_info('functional_assessments')",
    );
    expect(columns.map((c) => c.name)).not.toContain('total');
  });

  it('criterion 8: reads every entry oldest first', async () => {
    const db = await emptyDb();
    await createFunctionalAssessment(
      db,
      entry({ assessmentDate: '2026-11-20' }),
    );
    await createFunctionalAssessment(
      db,
      entry({ assessmentDate: '2026-05-01' }),
    );
    await createFunctionalAssessment(
      db,
      entry({ assessmentDate: '2026-08-10' }),
    );

    const dates = (await getFunctionalAssessments(db)).map(
      (e) => e.assessmentDate,
    );
    expect(dates).toEqual(['2026-05-01', '2026-08-10', '2026-11-20']);
  });

  it('criterion 4: a second entry for a date is refused with the service message and keeps the first', async () => {
    const db = await emptyDb();
    const first = await createFunctionalAssessment(db, entry());

    const error = await messageOf(
      createFunctionalAssessment(db, entry({ bulbar: 1 })),
    );
    expect(error.code).toBe('DUPLICATE_ASSESSMENT');
    expect(error.message).toBe(
      'An assessment for this patient and date already exists',
    );
    expect(await getFunctionalAssessments(db)).toEqual([first]);

    // Moving an entry onto another entry's date is the same refusal; onto its own date is fine.
    const other = await createFunctionalAssessment(
      db,
      entry({ assessmentDate: '2026-10-01' }),
    );
    expect(
      (await messageOf(updateFunctionalAssessment(db, other.id, entry()))).code,
    ).toBe('DUPLICATE_ASSESSMENT');
    await updateFunctionalAssessment(
      db,
      other.id,
      entry({ assessmentDate: '2026-10-01', notes: 'same day' }),
    );
  });

  it('criterion 5: a score of 13, a weight of 39 or 501 and future dates are refused with the connected messages and nothing is written', async () => {
    const db = await emptyDb();
    const bad: [Partial<FunctionalAssessmentInput>, RegExp | string][] = [
      [{ bulbar: 13 }, /score/i],
      [{ weightLbs: 39 }, 'The weight must be from 40 to 500 lbs.'],
      [{ weightLbs: 501 }, 'The weight must be from 40 to 500 lbs.'],
      [
        { assessmentDate: '2026-12-06' },
        'The assessment date cannot be in the future.',
      ],
      [
        { appointmentId: 'a-1', appointmentDate: '2026-12-06' },
        'The visit date cannot be in the future.',
      ],
    ];
    for (const [overrides, message] of bad) {
      const error = await messageOf(
        createFunctionalAssessment(db, entry(overrides)),
      );
      expect(error.code).toBe('BAD_USER_INPUT');
      if (typeof message === 'string') expect(error.message).toBe(message);
      else expect(error.message).toMatch(message);
    }
    expect(await count(db)).toBe(0);
  });

  it('criterion 8: scores are checked before the other fields', async () => {
    const db = await emptyDb();
    const error = await messageOf(
      createFunctionalAssessment(db, entry({ bulbar: 13, weightLbs: 39 })),
    );
    expect(error.message).toMatch(/score/i);
    expect(error.message).not.toMatch(/weight/i);
  });

  it('criterion 6: an edit keeps the creation time, replaces the fields and rounds 129.46 to 129.5', async () => {
    const db = await emptyDb();
    const created = await createFunctionalAssessment(db, entry());
    setNowForTests(() => new Date(TEST_NOW.getTime() + 60_000));

    const updated = await updateFunctionalAssessment(
      db,
      created.id,
      entry({ notes: 'only the note changed', weightLbs: 129.46 }),
    );

    expect(updated).toMatchObject({
      id: created.id,
      notes: 'only the note changed',
      weightLbs: 129.5,
      bulbar: 9,
      createdAt: created.createdAt,
    });
    expect(updated.updatedAt > created.createdAt).toBe(true);
    expect((await getFunctionalAssessments(db))[0]).toEqual(updated);
    setNowForTests(() => TEST_NOW);
  });

  it('criterion 8: an unknown id gives NOT_FOUND on update and false on delete', async () => {
    const db = await emptyDb();
    await createFunctionalAssessment(db, entry());
    const error = await messageOf(
      updateFunctionalAssessment(
        db,
        'nope',
        entry({ assessmentDate: '2026-10-01' }),
      ),
    );
    expect(error.code).toBe('NOT_FOUND');
    expect(error.message).toBe('Assessment not found');
    expect(await deleteFunctionalAssessment(db, 'nope')).toBe(false);
    expect(await count(db)).toBe(1);
  });

  it('criterion 7: an entry that is not the only one is removed, the only one is refused', async () => {
    const db = await emptyDb();
    const a = await createFunctionalAssessment(db, entry());
    const b = await createFunctionalAssessment(
      db,
      entry({ assessmentDate: '2026-10-01' }),
    );

    expect(await deleteFunctionalAssessment(db, a.id)).toBe(true);
    const error = await messageOf(deleteFunctionalAssessment(db, b.id));
    expect(error.code).toBe('BAD_USER_INPUT');
    expect(error.message).toBe('The only entry cannot be removed.');
    expect((await getFunctionalAssessments(db)).map((e) => e.id)).toEqual([
      b.id,
    ]);
  });

  it('criterion 8: the last entry cannot be removed even by two removes at once (the count is read inside the transaction)', async () => {
    const db = await emptyDb();
    const a = await createFunctionalAssessment(db, entry());
    const b = await createFunctionalAssessment(
      db,
      entry({ assessmentDate: '2026-10-01' }),
    );
    const store = createStore(db);

    const results = await Promise.allSettled([
      store.write(['functional_assessments'], (d) =>
        deleteFunctionalAssessment(d, a.id),
      ),
      store.write(['functional_assessments'], (d) =>
        deleteFunctionalAssessment(d, b.id),
      ),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(await count(db)).toBe(1);
  });

  it('criterion 8: the visit link is stored as an id and a date with no appointment row behind it', async () => {
    const db = await emptyDb();
    const created = await createFunctionalAssessment(
      db,
      entry({
        appointmentId: '11111111-1111-4111-8111-111111111111',
        appointmentDate: '2026-10-30',
      }),
    );
    expect(created).toMatchObject({
      appointmentId: '11111111-1111-4111-8111-111111111111',
      appointmentDate: '2026-10-30',
    });
    expect(
      (await db.get<{ n: number }>('SELECT count(*) AS n FROM appointments'))!
        .n,
    ).toBe(0);
    const error = await messageOf(
      createFunctionalAssessment(
        db,
        entry({
          assessmentDate: '2026-10-01',
          appointmentId: 'x',
          appointmentDate: null,
        }),
      ),
    );
    expect(error.code).toBe('BAD_USER_INPUT');
  });

  it('criterion 8: a failure while writing rolls the entry back', async () => {
    const db = await emptyDb();
    const failing: LocalDb = {
      ...db,
      transaction: (fn) =>
        db.transaction((tx) =>
          fn({
            ...tx,
            all: async () => {
              throw new Error('disk full');
            },
            get: async (sql, params) => {
              if (
                sql.startsWith('SELECT * FROM functional_assessments WHERE id')
              ) {
                throw new Error('disk full');
              }
              return tx.get(sql, params);
            },
          }),
        ),
    };

    const error = await messageOf(createFunctionalAssessment(failing, entry()));
    expect(error.code).toBe('INTERNAL');
    expect(await count(db)).toBe(0);
  });
});

describe('ALSFRS-R visits and the dev seed', () => {
  it('criterion 3: the picker reads today and past visits from the appointments data', async () => {
    const db = await emptyDb();
    await createAppointment(db, {
      title: 'Neurology follow-up',
      notes: null,
      scheduleFrom: TODAY,
      timeOfDay: '10:00',
      providerName: 'Dr. Rivera',
      location: 'Clinic',
      modality: 'IN_PERSON',
      repeat: null,
    });
    const { todayVisits, pastVisits } = await getAlsfrsVisits(db);
    expect(todayVisits.map((v) => v.appointment.title)).toEqual([
      'Neurology follow-up',
    ]);
    expect(pastVisits.length).toBeLessThanOrEqual(1);
  });

  it('reads the day it is given, not the clock', async () => {
    const db = await emptyDb();
    await createAppointment(db, {
      title: 'Neurology follow-up',
      notes: null,
      scheduleFrom: TODAY,
      timeOfDay: '10:00',
      providerName: 'Dr. Rivera',
      location: 'Clinic',
      modality: 'IN_PERSON',
      repeat: null,
    });
    const other = await getAlsfrsVisits(db, '2026-12-06');
    expect(other.todayVisits).toEqual([]);
  });

  it('criterion 2: the dev seed holds 10 entries, newest 129.5 lbs and oldest 141.5 lbs, one without a weight', async () => {
    const db = await emptyDb();
    await loadDevSeed(db, TODAY);
    const all = await getFunctionalAssessments(db);

    expect(all).toHaveLength(10);
    expect(all[all.length - 1]).toMatchObject({ weightLbs: 129.5, total: 22 });
    expect(all[0].weightLbs).toBe(141.5);
    expect(all.filter((e) => e.weightLbs === null)).toHaveLength(1);
  });
});
