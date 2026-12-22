import {
  addDays,
  toDayNumber,
  weekdayOf,
} from '@alsli-lite/shared/dist/date/calendar';

import type { CareRoutineInput } from '../shared/types';
import {
  createCareRoutine,
  deleteCareRoutine,
  endCareRoutine,
  getCareRoutineDaySummary,
  getCareRoutines,
  getCareRoutinesForDate,
  previewCareRoutineChange,
  setCareRoutineDone,
  setCareRoutineNote,
  updateCareRoutine,
} from './careRoutines';
import { setNowForTests } from './clock';
import { loadDevSeed } from './devSeed';
import { LocalDataError } from './errors';
import { openDatabase } from './expoSqlite';
import { migrate } from './migrate';
import type { LocalDb } from './sqlite';
import {
  TEST_NOW,
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';

// 5 December 2026, a Saturday (TEST_NOW).
const TODAY = '2026-12-05';
const day = (offset: number) => addDays(TODAY, offset);

async function emptyDb(): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase('careRoutines.db');
  await migrate(db);
  return db;
}

async function seededDb(): Promise<LocalDb> {
  const db = await emptyDb();
  await loadDevSeed(db, TODAY);
  return db;
}

function input(overrides: Partial<CareRoutineInput> = {}): CareRoutineInput {
  return {
    title: 'Evening calf stretch',
    category: 'MOBILITY',
    scheduleFrom: TODAY,
    timeOfDay: '19:00',
    durationMinutes: 10,
    instructions: 'Hold each stretch',
    repeat: { frequency: 'DAILY', interval: 1 },
    ...overrides,
  };
}

type SessionRow = {
  id: string;
  routine_id: string;
  date: string;
  time_of_day: string;
  done: number;
  note: string | null;
};

async function sessionsOf(db: LocalDb, routineId: string, where = '1 = 1') {
  return db.all<SessionRow>(
    `SELECT * FROM care_routine_occurrences WHERE routine_id = ? AND ${where} ORDER BY date`,
    [routineId],
  );
}

async function idOfTitle(db: LocalDb, title: string): Promise<string> {
  return (await db.get<{ id: string }>(
    'SELECT id FROM care_routines WHERE title = ?',
    [title],
  ))!.id;
}

async function sessionIdOn(
  db: LocalDb,
  title: string,
  date: string,
): Promise<string> {
  const routineId = await idOfTitle(db, title);
  await getCareRoutinesForDate(db, date);
  return (await db.get<{ id: string }>(
    'SELECT id FROM care_routine_occurrences WHERE routine_id = ? AND date = ?',
    [routineId, date],
  ))!.id;
}

async function count(db: LocalDb, table: string, where = '1 = 1') {
  return (await db.get<{ n: number }>(
    `SELECT count(*) AS n FROM ${table} WHERE ${where}`,
  ))!.n;
}

async function everything(db: LocalDb) {
  const out: Record<string, unknown[]> = {};
  for (const table of ['care_routines', 'care_routine_occurrences']) {
    out[table] = await db.all(`SELECT * FROM ${table} ORDER BY 1`);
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

// A db whose first matching write inside a transaction throws.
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

// Fails the first read inside a transaction that matches (the read-back of a saved record).
function failingReadBack(db: LocalDb, pattern: RegExp): LocalDb {
  const wrap = (tx: LocalDb): LocalDb => ({
    ...tx,
    get: async (sql, params) => {
      if (pattern.test(sql)) throw new Error('read failed');
      return tx.get(sql, params);
    },
  });
  return { ...db, transaction: (fn) => db.transaction((tx) => fn(wrap(tx))) };
}

const WEEKDAY_NAMES = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

// The titles on each of `days` days from `from`, in the order the Tasks tab lists them.
async function titlesOnDays(db: LocalDb, from: string, days: number) {
  const out: Record<string, string[]> = {};
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    out[date] = (await getCareRoutinesForDate(db, date)).map(
      (s) => s.routine.title,
    );
  }
  return out;
}

afterEach(() => setNowForTests(() => TEST_NOW));
afterAll(restoreLocalClock);

describe('first launch', () => {
  it('criterion 10: with nothing saved, the list and today are empty and the banner reads 0 of 0', async () => {
    const db = await emptyDb();

    expect(await getCareRoutines(db, TODAY)).toEqual([]);
    expect(await getCareRoutinesForDate(db, TODAY)).toEqual([]);
    expect(await getCareRoutineDaySummary(db, TODAY)).toEqual({
      date: TODAY,
      scheduled: 0,
      logged: 0,
    });
  });
});

describe('adding routines', () => {
  it('criterion 10: a daily routine shows on today with its time, and the preview names the same day (R-L10, R-L14)', async () => {
    const db = await emptyDb();
    const form = input({ instructions: '  Hold each stretch  ' });

    const preview = await previewCareRoutineChange(db, null, form);
    expect(await count(db, 'care_routines')).toBe(0);
    expect(preview).toMatchObject({
      firstChangedDate: TODAY,
      nextOccurrence: day(1),
      backfillFrom: null,
      today: { date: TODAY, timeOfDay: '19:00', change: 'ADDED' },
    });

    const saved = await createCareRoutine(db, form);
    expect(saved).toMatchObject({
      title: 'Evening calf stretch',
      category: 'MOBILITY',
      startDate: TODAY,
      endDate: null,
      scheduleFrom: TODAY,
      timeOfDay: '19:00',
      durationMinutes: 10,
      instructions: 'Hold each stretch',
      repeat: { frequency: 'DAILY', interval: 1, weekdays: [] },
    });
    expect(await getCareRoutines(db, TODAY)).toEqual([saved]);
    expect(await getCareRoutinesForDate(db, TODAY)).toEqual([
      expect.objectContaining({
        date: TODAY,
        timeOfDay: '19:00',
        durationMinutes: 10,
        done: false,
        note: null,
        routine: saved,
      }),
    ]);
    expect(await getCareRoutineDaySummary(db, TODAY)).toMatchObject({
      scheduled: 1,
      logged: 0,
    });
  });

  it('criterion 10: no duration and blank instructions are stored as null', async () => {
    const db = await emptyDb();

    const saved = await createCareRoutine(
      db,
      input({ durationMinutes: null, instructions: '   ' }),
    );

    expect(saved).toMatchObject({ durationMinutes: null, instructions: null });
  });

  it('criterion 10: a weekly routine on chosen weekdays appears only on those days of the next weeks (R-L5)', async () => {
    const db = await emptyDb();
    await createCareRoutine(
      db,
      input({
        title: 'Speech',
        scheduleFrom: day(2),
        repeat: {
          frequency: 'WEEKLY',
          interval: 1,
          weekdays: ['TUESDAY', 'THURSDAY'],
        },
      }),
    );

    const days = await titlesOnDays(db, TODAY, 21);
    const withSession = Object.keys(days).filter((d) => days[d]!.length > 0);
    expect(withSession.length).toBe(6);
    for (const date of withSession) {
      expect(['TUESDAY', 'THURSDAY']).toContain(
        WEEKDAY_NAMES[weekdayOf(toDayNumber(date))],
      );
      expect(date >= day(2)).toBe(true);
    }
    expect(withSession[0]).toBe(day(3));
  });

  it('criterion 10: a monthly routine with an interval of 2 appears on the 10th of every second month (R-L5)', async () => {
    const db = await emptyDb();
    await createCareRoutine(
      db,
      input({
        title: 'Review',
        scheduleFrom: '2026-12-10',
        repeat: { frequency: 'MONTHLY', interval: 2 },
      }),
    );

    const dates: string[] = [];
    for (const date of [
      '2026-12-10',
      '2027-01-10',
      '2027-02-10',
      '2027-03-10',
      '2027-04-10',
    ]) {
      if ((await getCareRoutinesForDate(db, date)).length > 0) dates.push(date);
    }
    expect(dates).toEqual(['2026-12-10', '2027-02-10', '2027-04-10']);
    expect(await getCareRoutinesForDate(db, '2027-01-11')).toEqual([]);
  });

  it('criterion 10: a start in the past backfills unlogged sessions, up to a year back (R-L10, R-L14)', async () => {
    const db = await emptyDb();
    const preview = await previewCareRoutineChange(
      db,
      null,
      input({ scheduleFrom: day(-10) }),
    );
    expect(preview.backfillFrom).toBe(day(-10));

    const saved = await createCareRoutine(
      db,
      input({ scheduleFrom: day(-10) }),
    );

    const past = await sessionsOf(db, saved.id, `date < '${TODAY}'`);
    expect(past.length).toBe(10);
    expect(past.every((s) => s.done === 0 && s.note === null)).toBe(true);
    expect(await getCareRoutineDaySummary(db, day(-3))).toMatchObject({
      scheduled: 1,
      logged: 0,
    });
  });

  it('criterion 10: a routine starting later is listed for today but has no session before its start (R-L22, R-L23)', async () => {
    const db = await emptyDb();
    const saved = await createCareRoutine(db, input({ scheduleFrom: day(5) }));

    expect(await getCareRoutines(db, TODAY)).toEqual([saved]);
    expect(await getCareRoutinesForDate(db, TODAY)).toEqual([]);
    expect(await getCareRoutinesForDate(db, day(5))).toHaveLength(1);
  });

  it('criterion 10: top-up gives a day far ahead its sessions when it is read, and a day past the read limit shows none, with no error (R-L5)', async () => {
    const db = await emptyDb();
    const saved = await createCareRoutine(db, input());
    const before = await count(db, 'care_routine_occurrences');

    expect(await getCareRoutinesForDate(db, day(200))).toHaveLength(1);
    expect(await count(db, 'care_routine_occurrences')).toBeGreaterThan(before);
    const through = (await db.get<{ generated_through: string }>(
      'SELECT generated_through FROM care_routines WHERE id = ?',
      [saved.id],
    ))!.generated_through;
    expect(through >= day(200)).toBe(true);

    expect(await getCareRoutinesForDate(db, day(2000))).toEqual([]);
  });
});

describe('the list (the dev seed)', () => {
  it('criterion 10: the four routines show in time order, and today lists the sessions of the ones that repeat on a Saturday (R-L22)', async () => {
    const db = await seededDb();

    expect(
      (await getCareRoutines(db, TODAY)).map((r) => [r.timeOfDay, r.title]),
    ).toEqual([
      ['09:00', 'Diaphragmatic breathing'],
      ['10:30', 'Physiotherapy home program'],
      ['14:00', 'Speech and voice exercises'],
      ['19:00', 'Evening calf stretch'],
    ]);
    expect(
      (await getCareRoutinesForDate(db, TODAY)).map((s) => s.routine.title),
    ).toEqual(['Diaphragmatic breathing', 'Evening calf stretch']);
    expect(await getCareRoutineDaySummary(db, TODAY)).toMatchObject({
      scheduled: 2,
      logged: 0,
    });
  });

  it('criterion 10: routines at the same time are ordered by title, whatever the case (R-L22)', async () => {
    const db = await emptyDb();
    await createCareRoutine(db, input({ title: 'beta' }));
    await createCareRoutine(db, input({ title: 'Alpha' }));
    await createCareRoutine(db, input({ title: 'Gamma' }));

    expect((await getCareRoutines(db, TODAY)).map((r) => r.title)).toEqual([
      'Alpha',
      'beta',
      'Gamma',
    ]);
    expect(
      (await getCareRoutinesForDate(db, TODAY)).map((s) => s.routine.title),
    ).toEqual(['Alpha', 'beta', 'Gamma']);
  });

  it('criterion 10: a routine that ended before today is not listed, and one that ended today or later still is (R-L23)', async () => {
    const db = await seededDb();
    const id = await idOfTitle(db, 'Evening calf stretch');
    await db.run('UPDATE care_routines SET end_date = ? WHERE id = ?', [
      day(-1),
      id,
    ]);
    expect(
      (await getCareRoutines(db, TODAY)).map((r) => r.title),
    ).not.toContain('Evening calf stretch');
    expect((await getCareRoutines(db, day(-1))).map((r) => r.title)).toContain(
      'Evening calf stretch',
    );
    // Without a date, every routine is returned.
    expect(await getCareRoutines(db)).toHaveLength(4);
    // Past days keep their sessions.
    expect(
      (await getCareRoutinesForDate(db, day(-2))).map((s) => s.routine.title),
    ).toContain('Evening calf stretch');
  });

  it('criterion 10: an impossible date is refused as BAD_USER_INPUT', async () => {
    const db = await emptyDb();

    expect((await refusal(getCareRoutinesForDate(db, '2026-02-30'))).code).toBe(
      'BAD_USER_INPUT',
    );
    expect((await refusal(getCareRoutines(db, '2026-02-30'))).code).toBe(
      'BAD_USER_INPUT',
    );
  });
});

describe('ticking and noting a session', () => {
  it('criterion 10: ticking sets done in that column only and survives a re-read; unticking keeps the note (R-L17)', async () => {
    const db = await seededDb();
    const id = await sessionIdOn(db, 'Diaphragmatic breathing', TODAY);

    expect(await setCareRoutineNote(db, id, 'Felt easier')).toMatchObject({
      done: false,
      note: 'Felt easier',
    });
    expect(await setCareRoutineDone(db, id, true)).toMatchObject({
      done: true,
      note: 'Felt easier',
    });
    expect(
      (await getCareRoutinesForDate(db, TODAY)).find((s) => s.id === id),
    ).toMatchObject({ done: true, note: 'Felt easier' });
    expect(await getCareRoutineDaySummary(db, TODAY)).toMatchObject({
      logged: 1,
    });

    expect(await setCareRoutineDone(db, id, false)).toMatchObject({
      done: false,
      note: 'Felt easier',
    });
    // A note alone still counts as logged.
    expect(await getCareRoutineDaySummary(db, TODAY)).toMatchObject({
      logged: 1,
    });
  });

  it('criterion 10: a note is trimmed, a blank or null note clears it, and done is not changed (R-L17)', async () => {
    const db = await seededDb();
    const id = await sessionIdOn(db, 'Diaphragmatic breathing', TODAY);
    await setCareRoutineDone(db, id, true);

    expect(await setCareRoutineNote(db, id, '  Slow day  ')).toMatchObject({
      note: 'Slow day',
      done: true,
    });
    expect(await setCareRoutineNote(db, id, '   ')).toMatchObject({
      note: null,
      done: true,
    });
    await setCareRoutineNote(db, id, 'again');
    expect(await setCareRoutineNote(db, id, null)).toMatchObject({
      note: null,
    });
    expect(await setCareRoutineNote(db, id, 'x'.repeat(1000))).toMatchObject({
      note: 'x'.repeat(1000),
    });
  });

  it("criterion 10: a note over 1000 characters is refused with shared's message and nothing is stored (R-L17)", async () => {
    const db = await seededDb();
    const id = await sessionIdOn(db, 'Diaphragmatic breathing', TODAY);
    await setCareRoutineNote(db, id, 'kept');

    const error = await refusal(setCareRoutineNote(db, id, 'x'.repeat(1001)));

    expect(error.code).toBe('BAD_USER_INPUT');
    expect(error.message).toBe('The note is too long.');
    expect(
      (await getCareRoutinesForDate(db, TODAY)).find((s) => s.id === id),
    ).toMatchObject({ note: 'kept' });
  });

  it('criterion 10: any past day stays editable, and a session on a future day cannot be ticked or noted (R-L1)', async () => {
    const db = await seededDb();
    const past = await sessionIdOn(db, 'Diaphragmatic breathing', day(-21));
    const future = await sessionIdOn(db, 'Diaphragmatic breathing', day(1));

    expect(await setCareRoutineDone(db, past, true)).toMatchObject({
      done: true,
    });
    expect(await setCareRoutineDone(db, past, false)).toMatchObject({
      done: false,
    });

    const before = await everything(db);
    expect((await refusal(setCareRoutineDone(db, future, true))).code).toBe(
      'BAD_USER_INPUT',
    );
    expect((await refusal(setCareRoutineNote(db, future, 'hi'))).code).toBe(
      'BAD_USER_INPUT',
    );
    expect(await everything(db)).toEqual(before);
  });

  it('criterion 10: a malformed id is NOT_FOUND, and so is a session that was removed (already gone)', async () => {
    const db = await seededDb();
    const id = await sessionIdOn(db, 'Evening calf stretch', TODAY);
    const routineId = await idOfTitle(db, 'Evening calf stretch');
    await db.run('DELETE FROM care_routines WHERE id = ?', [routineId]);

    for (const bad of ['not-an-id', '', id]) {
      expect((await refusal(setCareRoutineDone(db, bad, true))).code).toBe(
        'NOT_FOUND',
      );
      expect((await refusal(setCareRoutineNote(db, bad, 'x'))).code).toBe(
        'NOT_FOUND',
      );
    }
  });
});

describe('editing a routine (the dev seed)', () => {
  // The seed's Evening calf stretch: daily at 19:00 from sixty days back, with done and skipped
  // past sessions.
  async function calfStretch(db: LocalDb) {
    const id = await idOfTitle(db, 'Evening calf stretch');
    const row = (await db.get<{ schedule_from: string }>(
      'SELECT schedule_from FROM care_routines WHERE id = ?',
      [id],
    ))!;
    return {
      id,
      form: input({
        scheduleFrom: row.schedule_from,
        instructions: 'Caregiver-assisted; hold each stretch for 20 seconds.',
      }),
    };
  }

  it('criterion 10: a new time keeps logged past sessions, moves today and later, and the preview names the first changed day (R-L6, R-L11)', async () => {
    const db = await seededDb();
    const { id, form } = await calfStretch(db);
    const pastBefore = await sessionsOf(db, id, `date < '${TODAY}'`);
    expect(pastBefore.some((s) => s.done === 1)).toBe(true);

    const changed = { ...form, timeOfDay: '20:30' };
    const preview = await previewCareRoutineChange(db, id, changed);
    expect(preview).toMatchObject({
      firstChangedDate: TODAY,
      backfillFrom: null,
      today: { date: TODAY, timeOfDay: '20:30', change: 'REPLACED' },
    });
    // The dry run wrote nothing.
    expect(await sessionsOf(db, id, `date >= '${TODAY}'`)).toEqual(
      (await sessionsOf(db, id)).filter((s) => s.date >= TODAY),
    );

    const saved = await updateCareRoutine(db, id, changed);
    expect(saved.timeOfDay).toBe('20:30');

    expect(await sessionsOf(db, id, `date < '${TODAY}'`)).toEqual(pastBefore);
    const todayOn = await sessionsOf(db, id, `date >= '${TODAY}'`);
    expect(todayOn.length).toBeGreaterThan(0);
    expect(todayOn.every((s) => s.time_of_day === '20:30')).toBe(true);
  });

  it('criterion 10: a session done today stays, and the new time starts tomorrow', async () => {
    const db = await seededDb();
    const { id, form } = await calfStretch(db);
    const todays = await sessionIdOn(db, 'Evening calf stretch', TODAY);
    await setCareRoutineDone(db, todays, true);

    const changed = { ...form, timeOfDay: '20:30' };
    expect(await previewCareRoutineChange(db, id, changed)).toMatchObject({
      firstChangedDate: day(1),
      today: { date: TODAY, logged: true, change: 'KEPT_LOGGED' },
    });
    await updateCareRoutine(db, id, changed);

    const [today] = await sessionsOf(db, id, `date = '${TODAY}'`);
    expect(today).toMatchObject({ id: todays, time_of_day: '19:00', done: 1 });
    const [tomorrow] = await sessionsOf(db, id, `date = '${day(1)}'`);
    expect(tomorrow!.time_of_day).toBe('20:30');
  });

  it('criterion 10: a new title is a label: every day shows it and no session changes (R-L6)', async () => {
    const db = await seededDb();
    const { id, form } = await calfStretch(db);
    const before = await sessionsOf(db, id);

    expect(
      await previewCareRoutineChange(db, id, {
        ...form,
        title: 'Calf stretch',
      }),
    ).toMatchObject({ firstChangedDate: null });
    await updateCareRoutine(db, id, { ...form, title: 'Calf stretch' });

    expect(await sessionsOf(db, id)).toEqual(before);
    expect(
      (await getCareRoutinesForDate(db, day(-5))).map((s) => s.routine.title),
    ).toContain('Calf stretch');
  });

  it('criterion 10: with history, a start before today that is not the stored one is refused, and a stored one sent back is accepted (R-L11)', async () => {
    const db = await seededDb();
    const { id, form } = await calfStretch(db);

    const error = await refusal(
      updateCareRoutine(db, id, { ...form, scheduleFrom: day(-5) }),
    );
    expect(error.code).toBe('BAD_USER_INPUT');
    expect(await updateCareRoutine(db, id, form)).toMatchObject({ id });
  });
});

describe('ending and removing', () => {
  it("criterion 10: ending keeps past days and a session done today, drops the unlogged ones from tomorrow, and the routine leaves today's list (R-L12)", async () => {
    const db = await seededDb();
    const id = await idOfTitle(db, 'Evening calf stretch');
    const todays = await sessionIdOn(db, 'Evening calf stretch', TODAY);
    await setCareRoutineDone(db, todays, true);
    await getCareRoutinesForDate(db, day(3));
    const pastBefore = await sessionsOf(db, id, `date < '${TODAY}'`);

    expect(await endCareRoutine(db, id)).toEqual({ id, endDate: day(-1) });

    expect(await sessionsOf(db, id, `date < '${TODAY}'`)).toEqual(pastBefore);
    expect(
      (await sessionsOf(db, id, `date >= '${TODAY}'`)).map((s) => s.id),
    ).toEqual([todays]);
    expect(
      (await getCareRoutines(db, TODAY)).map((r) => r.title),
    ).not.toContain('Evening calf stretch');
    expect(
      (await getCareRoutinesForDate(db, day(3))).map((s) => s.routine.title),
    ).not.toContain('Evening calf stretch');
    // Past days still show it.
    expect(
      (await getCareRoutinesForDate(db, day(-4))).map((s) => s.routine.title),
    ).toContain('Evening calf stretch');
  });

  it('criterion 10: ending twice keeps the first end date, and a session with a note but not done stays too', async () => {
    const db = await seededDb();
    const id = await idOfTitle(db, 'Evening calf stretch');
    const todays = await sessionIdOn(db, 'Evening calf stretch', TODAY);
    await setCareRoutineNote(db, todays, 'Skipped, tired');

    await endCareRoutine(db, id);
    expect(await sessionsOf(db, id, `date = '${TODAY}'`)).toHaveLength(1);
    expect(await endCareRoutine(db, id)).toEqual({ id, endDate: day(-1) });
  });

  it('criterion 10: a routine with no history is refused when ended, and removing it deletes it with its sessions (R-L12, R-L13)', async () => {
    const db = await emptyDb();
    const saved = await createCareRoutine(db, input());

    const error = await refusal(endCareRoutine(db, saved.id));
    expect(error.code).toBe('BAD_USER_INPUT');
    expect(error.message).toMatch(/no history/);
    expect(await count(db, 'care_routines')).toBe(1);

    expect(await deleteCareRoutine(db, saved.id)).toBe(true);
    expect(await count(db, 'care_routines')).toBe(0);
    expect(await count(db, 'care_routine_occurrences')).toBe(0);
    expect(await getCareRoutines(db, TODAY)).toEqual([]);
  });

  it('criterion 10: removing an unknown or malformed id returns false, and ending one is NOT_FOUND (R-L34)', async () => {
    const db = await seededDb();
    const before = await everything(db);
    const unknown = '11111111-1111-4111-8111-111111111111';

    for (const id of ['not-an-id', '', unknown]) {
      expect(await deleteCareRoutine(db, id)).toBe(false);
      expect((await refusal(endCareRoutine(db, id))).code).toBe('NOT_FOUND');
      expect((await refusal(updateCareRoutine(db, id, input()))).code).toBe(
        'NOT_FOUND',
      );
      expect(
        (await refusal(previewCareRoutineChange(db, id, input()))).code,
      ).toBe('NOT_FOUND');
    }
    expect(await everything(db)).toEqual(before);
  });
});

describe('validation', () => {
  it("criterion 10: a blank title, a start more than a year back and a routine with an end date are refused with the rule's message, in the save and the preview, and nothing is saved (R-L3, R-L10)", async () => {
    const db = await emptyDb();
    const cases: Partial<CareRoutineInput>[] = [
      { title: '   ' },
      { scheduleFrom: day(-400) },
      { repeat: { frequency: 'DAILY', interval: 1, endsOn: day(30) } },
      { repeat: { frequency: 'DAILY', interval: 1, occurrenceCount: 3 } },
      { repeat: { frequency: 'YEARLY', interval: 1 } },
    ];

    for (const overrides of cases) {
      const saved = await refusal(createCareRoutine(db, input(overrides)));
      const previewed = await refusal(
        previewCareRoutineChange(db, null, input(overrides)),
      );
      expect(saved.code).toBe('BAD_USER_INPUT');
      expect(previewed).toMatchObject({
        code: 'BAD_USER_INPUT',
        message: saved.message,
      });
    }
    expect(await count(db, 'care_routines')).toBe(0);
    expect(await count(db, 'care_routine_occurrences')).toBe(0);
  });

  it('criterion 10: a blank title is refused before a date error', async () => {
    const db = await emptyDb();

    const error = await refusal(
      createCareRoutine(db, input({ title: ' ', scheduleFrom: day(-400) })),
    );

    expect(error.message).toMatch(/title/i);
  });
});

describe('rollback', () => {
  it('criterion 10: a failing write rolls the whole save back, on an add and on an edit', async () => {
    const db = await seededDb();
    const before = await everything(db);

    const add = failingOn(db, /INSERT INTO care_routine_occurrences/);
    expect((await refusal(createCareRoutine(add, input()))).code).toBe(
      'INTERNAL',
    );
    expect(await everything(db)).toEqual(before);

    const id = await idOfTitle(db, 'Evening calf stretch');
    const row = (await db.get<{ schedule_from: string }>(
      'SELECT schedule_from FROM care_routines WHERE id = ?',
      [id],
    ))!;
    const edit = failingOn(db, /INSERT INTO care_routine_occurrences/);
    expect(
      (
        await refusal(
          updateCareRoutine(
            edit,
            id,
            input({ scheduleFrom: row.schedule_from, timeOfDay: '20:30' }),
          ),
        )
      ).code,
    ).toBe('INTERNAL');
    expect(await everything(db)).toEqual(before);
  });

  it('criterion 10: a failing read-back of the saved record rolls the add back, so a retry cannot store it twice', async () => {
    const db = await emptyDb();

    const failing = failingReadBack(db, /FROM care_routines WHERE id/);
    await refusal(createCareRoutine(failing, input()));

    expect(await count(db, 'care_routines')).toBe(0);
    expect(await count(db, 'care_routine_occurrences')).toBe(0);
    await createCareRoutine(db, input());
    expect(await count(db, 'care_routines')).toBe(1);
  });

  it('criterion 10: a failing end or tick changes nothing', async () => {
    const db = await seededDb();
    const id = await idOfTitle(db, 'Evening calf stretch');
    const session = await sessionIdOn(db, 'Evening calf stretch', TODAY);
    const before = await everything(db);

    await refusal(endCareRoutine(failingOn(db, /UPDATE care_routines/), id));
    await refusal(
      setCareRoutineDone(
        failingOn(db, /UPDATE care_routine_occurrences/),
        session,
        true,
      ),
    );

    expect(await everything(db)).toEqual(before);
  });
});

describe('a sheet opened before midnight', () => {
  it("criterion 10: preview, save and end plan for the sheet's fixed today even after the clock passes midnight", async () => {
    const db = await emptyDb();
    const form = input({ scheduleFrom: day(-2) });
    const preview = await previewCareRoutineChange(db, null, form, TODAY);

    // The phone's clock is now the next day; the sheet still holds TODAY.
    setNowForTests(() => new Date(TEST_NOW.getTime() + 13 * 3600 * 1000));
    const saved = await createCareRoutine(db, form, TODAY);

    expect(preview.today?.date).toBe(TODAY);
    expect(await getCareRoutinesForDate(db, TODAY)).toHaveLength(1);
    const ended = await endCareRoutine(db, saved.id, TODAY);
    expect(ended.endDate).toBe(day(-1));
  });
});
