import { addDays } from '@alsli-lite/shared/dist/date/calendar';

import type { AppointmentInput } from '../shared/types';
import {
  createAppointment,
  getPastAppointmentOccurrences,
  getUpcomingAppointments,
  getVisitsNeedingOutcomeCount,
  logAppointmentOutcome,
  previewAppointmentChange,
  setAppointmentPrepNotes,
  updateAppointment,
} from './appointments';
import { setNowForTests } from './clock';
import { loadDevSeed } from './devSeed';
import { LocalDataError } from './errors';
import { openDatabase } from './expoSqlite';
import { isUuid } from './ids';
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
  const db = await openDatabase('appointments.db');
  await migrate(db);
  return db;
}

async function seededDb(): Promise<LocalDb> {
  const db = await emptyDb();
  await loadDevSeed(db, TODAY);
  return db;
}

function input(overrides: Partial<AppointmentInput> = {}): AppointmentInput {
  return {
    title: 'Neurology follow-up',
    notes: null,
    scheduleFrom: day(3),
    timeOfDay: '10:00',
    providerName: 'Dr. Rivera',
    location: 'Clinic',
    modality: 'IN_PERSON',
    repeat: null,
    ...overrides,
  };
}

type VisitRow = {
  id: string;
  appointment_id: string;
  date: string;
  time_of_day: string;
  outcome: string | null;
  visit_summary: string | null;
  prep_notes: string | null;
};

async function visitsOf(db: LocalDb, appointmentId: string, where = '1 = 1') {
  return db.all<VisitRow>(
    `SELECT * FROM appointment_occurrences WHERE appointment_id = ? AND ${where} ORDER BY date`,
    [appointmentId],
  );
}

async function idOfTitle(db: LocalDb, title: string): Promise<string> {
  return (await db.get<{ id: string }>(
    'SELECT id FROM appointments WHERE title = ?',
    [title],
  ))!.id;
}

async function visitOn(db: LocalDb, appointmentId: string, date: string) {
  return (await db.get<VisitRow>(
    'SELECT * FROM appointment_occurrences WHERE appointment_id = ? AND date = ?',
    [appointmentId, date],
  ))!;
}

async function count(db: LocalDb, table: string, where = '1 = 1') {
  return (await db.get<{ n: number }>(
    `SELECT count(*) AS n FROM ${table} WHERE ${where}`,
  ))!.n;
}

async function everything(db: LocalDb) {
  const out: Record<string, unknown[]> = {};
  for (const table of ['appointments', 'appointment_occurrences']) {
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

afterEach(() => setNowForTests(() => TEST_NOW));
afterAll(restoreLocalClock);

const WEEKDAY_NAMES = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

describe('first launch', () => {
  it('criterion 1: with nothing saved, both lists are empty and nothing needs an outcome', async () => {
    const db = await emptyDb();

    expect(await getUpcomingAppointments(db)).toEqual([]);
    expect(await getPastAppointmentOccurrences(db)).toEqual([]);
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(0);
  });
});

describe('adding appointments', () => {
  it('criterion 2: a one-off shows under Upcoming with its date, time, provider and place, and the preview names the same day', async () => {
    const db = await emptyDb();
    const form = input({ notes: 'Bring the log', modality: 'TELEHEALTH' });

    const preview = await previewAppointmentChange(db, null, form);
    expect(await count(db, 'appointments')).toBe(0);
    expect(preview).toMatchObject({
      firstChangedDate: day(3),
      nextOccurrence: day(3),
      backfillFrom: null,
      prepNotesMoves: [],
    });

    const saved = await createAppointment(db, form);
    expect(saved).toMatchObject({
      title: 'Neurology follow-up',
      notes: 'Bring the log',
      scheduleFrom: day(3),
      startDate: day(3),
      modality: 'TELEHEALTH',
      repeat: null,
    });
    expect(await getUpcomingAppointments(db)).toEqual([
      expect.objectContaining({
        date: day(3),
        timeOfDay: '10:00',
        providerName: 'Dr. Rivera',
        location: 'Clinic',
        modality: 'TELEHEALTH',
        logged: false,
        prepNotes: null,
        appointment: expect.objectContaining({
          id: saved.id,
          title: 'Neurology follow-up',
          visitsRemaining: null,
          repeat: null,
        }),
      }),
    ]);
    expect(await getPastAppointmentOccurrences(db)).toEqual([]);
  });

  it('criterion 3: a weekly series on two weekdays that ends after 4 visits is one Upcoming line with its next visit and 4 visits remaining', async () => {
    const db = await emptyDb();
    // Today is a Saturday, so the next Monday is 2026-12-07.
    const series = await createAppointment(
      db,
      input({
        title: 'Physio',
        scheduleFrom: day(0),
        repeat: {
          frequency: 'WEEKLY',
          interval: 1,
          weekdays: ['MONDAY', 'WEDNESDAY'],
          occurrenceCount: 4,
        },
      }),
    );

    expect(series.repeat).toEqual({
      frequency: 'WEEKLY',
      interval: 1,
      weekdays: ['MONDAY', 'WEDNESDAY'],
      endsOn: null,
      occurrenceCount: 4,
    });
    const upcoming = await getUpcomingAppointments(db);
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0]).toMatchObject({
      date: '2026-12-07',
      appointment: { id: series.id, visitsRemaining: 4 },
    });
    // Four visits in all, no more.
    expect(await count(db, 'appointment_occurrences')).toBe(4);
  });

  it('criterion 3: a weekly series that never ends and one that ends on a date are one line each, with no count', async () => {
    const db = await emptyDb();
    await createAppointment(
      db,
      input({
        title: 'Never ends',
        scheduleFrom: day(1),
        repeat: { frequency: 'WEEKLY', interval: 1, weekdays: ['SUNDAY'] },
      }),
    );
    await createAppointment(
      db,
      input({
        title: 'Ends on a date',
        scheduleFrom: day(2),
        repeat: {
          frequency: 'WEEKLY',
          interval: 1,
          weekdays: ['MONDAY'],
          endsOn: day(30),
        },
      }),
    );

    const upcoming = await getUpcomingAppointments(db);
    expect(upcoming.map((v) => [v.appointment.title, v.date])).toEqual([
      ['Never ends', day(1)],
      ['Ends on a date', day(2)],
    ]);
    expect(upcoming.map((v) => v.appointment.visitsRemaining)).toEqual([
      null,
      null,
    ]);
    // The date-bound series stops at its end date.
    const ends = await idOfTitle(db, 'Ends on a date');
    const dates = (await visitsOf(db, ends)).map((v) => v.date);
    expect(dates[dates.length - 1]! <= day(30)).toBe(true);
  });

  it("criterion 8: a series that starts more than a year back, or ends before it starts, is refused with the rule's message and nothing is saved; a one-off that far back is accepted", async () => {
    const db = await emptyDb();

    const old = await refusal(
      createAppointment(
        db,
        input({
          scheduleFrom: day(-400),
          repeat: { frequency: 'WEEKLY', interval: 1, weekdays: ['MONDAY'] },
        }),
      ),
    );
    expect(old.code).toBe('BAD_USER_INPUT');
    expect(old.message).toBe(
      'The start date can be at most one year before today.',
    );
    const backwards = await refusal(
      createAppointment(
        db,
        input({
          scheduleFrom: day(5),
          repeat: {
            frequency: 'DAILY',
            interval: 1,
            endsOn: day(2),
          },
        }),
      ),
    );
    expect(backwards.code).toBe('BAD_USER_INPUT');
    expect(backwards.message).toBe(
      "The end date is before the schedule's start.",
    );
    expect(await count(db, 'appointments')).toBe(0);
    expect(await count(db, 'appointment_occurrences')).toBe(0);

    await createAppointment(db, input({ scheduleFrom: day(-400) }));
    expect(await count(db, 'appointments')).toBe(1);
    expect((await getPastAppointmentOccurrences(db))[0]).toMatchObject({
      date: day(-400),
      needsOutcome: true,
    });
  });

  it("criterion 8: a weekly repeat with no weekday is not refused: shared gives it the start date's weekday, as the service does", async () => {
    const db = await emptyDb();
    const saved = await createAppointment(
      db,
      input({
        scheduleFrom: day(3),
        repeat: { frequency: 'WEEKLY', interval: 1, weekdays: [] },
      }),
    );
    const weekday = WEEKDAY_NAMES[new Date(`${day(3)}T00:00:00Z`).getUTCDay()];
    expect(saved.repeat?.weekdays).toEqual([weekday]);
    expect(await count(db, 'appointments')).toBe(1);
  });

  it('criterion 8: the preview refuses the same input the save does', async () => {
    const db = await emptyDb();
    const bad = input({
      scheduleFrom: day(-400),
      repeat: { frequency: 'DAILY', interval: 1 },
    });

    const preview = await refusal(previewAppointmentChange(db, null, bad));
    const save = await refusal(createAppointment(db, bad));
    expect(preview.message).toBe(save.message);
    expect(preview.code).toBe('BAD_USER_INPUT');
  });
});

describe('top-up on read', () => {
  it('criterion 11: a series that ran out of rows gets them through its next visit when the app is opened later', async () => {
    const db = await emptyDb();
    const series = await createAppointment(
      db,
      input({
        scheduleFrom: day(0),
        repeat: { frequency: 'DAILY', interval: 1 },
      }),
    );
    const stored = await db.get<{ generated_through: string }>(
      'SELECT generated_through FROM appointments WHERE id = ?',
      [series.id],
    );
    expect(stored!.generated_through).toBe(day(90));

    // Two hundred days later the stored rows stopped long ago.
    setNowForTests(() => new Date(2027, 5, 23, 12, 0, 0));
    const later = '2027-06-23';
    const upcoming = await getUpcomingAppointments(db);
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0]!.date).toBe(later);
    expect((await visitOn(db, series.id, later)).time_of_day).toBe('10:00');
    const after = await db.get<{ generated_through: string }>(
      'SELECT generated_through FROM appointments WHERE id = ?',
      [series.id],
    );
    expect(after!.generated_through).toBe(later);
    // Reading again makes no further rows.
    const rows = await count(db, 'appointment_occurrences');
    await getUpcomingAppointments(db);
    expect(await count(db, 'appointment_occurrences')).toBe(rows);
  });

  it('criterion 11: a next visit beyond the read limit has no row and is left out, and reading it is no error', async () => {
    const db = await emptyDb();
    // A yearly series whose first visit is 800 days away, with rows only through today (as if the
    // app had not been opened since it was saved).
    const id = '00000000-0000-4000-8000-0000000000aa';
    await db.run(
      `INSERT INTO appointments
         (id, title, provider_name, modality, location, notes, start_date, schedule_from,
          time_of_day, repeat_frequency, repeat_interval, repeat_weekdays, repeat_ends_on,
          repeat_count, generated_through, created_at, updated_at)
       VALUES (?, 'Far', 'Dr. Rivera', 'in_person', 'Clinic', NULL, ?, ?, '10:00', 'yearly', 1,
               NULL, NULL, NULL, ?, '2026-12-05T12:00:00.000Z', '2026-12-05T12:00:00.000Z')`,
      [id, day(0), day(800), day(0)],
    );

    expect(await getUpcomingAppointments(db)).toEqual([]);
    const stored = await db.get<{ generated_through: string }>(
      'SELECT generated_through FROM appointments WHERE id = ?',
      [id],
    );
    // Topped up to the limit (today + 730 days) and no further.
    expect(stored!.generated_through).toBe(day(730));
    expect(await count(db, 'appointment_occurrences')).toBe(0);
  });
});

describe('the lists (the dev seed)', () => {
  it('criterion 4: past visits show newest first, by date then time, and the banner count is the number flagged "needs outcome"', async () => {
    const db = await seededDb();
    // Two on one day: the later time comes first when newest-first.
    await createAppointment(
      db,
      input({ title: 'Morning', scheduleFrom: day(-2), timeOfDay: '09:00' }),
    );
    await createAppointment(
      db,
      input({ title: 'Evening', scheduleFrom: day(-2), timeOfDay: '17:00' }),
    );

    const past = await getPastAppointmentOccurrences(db);
    const keys = past.map((v) => `${v.date} ${v.timeOfDay}`);
    expect(keys).toEqual([...keys].sort().reverse());
    const sameDay = past.filter((v) => v.date === day(-2));
    expect(sameDay.map((v) => v.appointment.title)).toEqual([
      'Evening',
      'Morning',
    ]);

    const flagged = past.filter((v) => v.needsOutcome);
    expect(flagged.length).toBeGreaterThanOrEqual(3);
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(flagged.length);
    // The seed's logged visits are not flagged.
    expect(
      past.filter((v) => v.logged).every((v) => v.needsOutcome === false),
    ).toBe(true);
    // The Upcoming list has one line per appointment, soonest first.
    const upcoming = await getUpcomingAppointments(db);
    const titles = upcoming.map((v) => v.appointment.title);
    expect(new Set(titles).size).toBe(titles.length);
    const dates = upcoming.map((v) => `${v.date} ${v.timeOfDay}`);
    expect(dates).toEqual([...dates].sort());
  });

  it("criterion 11: today's visit is upcoming until it is logged, and counts as needing an outcome only once it is in the past", async () => {
    const db = await emptyDb();
    const { id } = await createAppointment(
      db,
      input({ scheduleFrom: day(0), timeOfDay: '09:00' }),
    );

    expect((await getUpcomingAppointments(db)).map((v) => v.date)).toEqual([
      day(0),
    ]);
    expect(await getPastAppointmentOccurrences(db)).toEqual([]);
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(0);

    const visit = await visitOn(db, id, day(0));
    await logAppointmentOutcome(db, visit.id, 'ATTENDED', null);
    expect(await getUpcomingAppointments(db)).toEqual([]);
    const past = await getPastAppointmentOccurrences(db);
    expect(past).toHaveLength(1);
    expect(past[0]).toMatchObject({
      date: day(0),
      logged: true,
      needsOutcome: false,
    });
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(0);
  });
});

describe('logging a visit', () => {
  it('criterion 5: Attended with a summary moves the visit to logged and lowers the banner count by one; both fields are written together', async () => {
    const db = await seededDb();
    const before = await getVisitsNeedingOutcomeCount(db);
    const target = (await getPastAppointmentOccurrences(db)).find(
      (v) => v.needsOutcome,
    )!;

    const logged = await logAppointmentOutcome(
      db,
      target.id,
      'ATTENDED',
      '  Went well.  ',
    );

    expect(logged).toMatchObject({
      id: target.id,
      outcome: 'ATTENDED',
      visitSummary: 'Went well.',
      logged: true,
    });
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(before - 1);
    const row = await db.get<VisitRow>(
      'SELECT * FROM appointment_occurrences WHERE id = ?',
      [target.id],
    );
    expect(row).toMatchObject({
      outcome: 'attended',
      visit_summary: 'Went well.',
    });
  });

  it('criterion 5: an outcome alone and a summary alone each count as logged, and clearing both unlogs the visit', async () => {
    const db = await emptyDb();
    const { id } = await createAppointment(
      db,
      input({ scheduleFrom: day(-3) }),
    );
    const visit = await visitOn(db, id, day(-3));
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(1);

    expect(
      await logAppointmentOutcome(db, visit.id, 'MISSED', null),
    ).toMatchObject({ outcome: 'MISSED', visitSummary: null, logged: true });
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(0);

    expect(
      await logAppointmentOutcome(db, visit.id, null, 'Called to rebook.'),
    ).toMatchObject({
      outcome: null,
      visitSummary: 'Called to rebook.',
      logged: true,
    });
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(0);

    // Blank means none: both cleared, the visit needs an outcome again.
    expect(
      await logAppointmentOutcome(db, visit.id, null, '   '),
    ).toMatchObject({ outcome: null, visitSummary: null, logged: false });
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(1);
  });

  it("criterion 5: a visit dated after today is refused with the connected app's message and nothing is stored", async () => {
    const db = await emptyDb();
    const { id } = await createAppointment(db, input());
    const visit = await visitOn(db, id, day(3));
    const before = await everything(db);

    const refused = await refusal(
      logAppointmentOutcome(db, visit.id, 'ATTENDED', 'Early.'),
    );

    expect(refused.code).toBe('BAD_USER_INPUT');
    expect(refused.message).toBe('The date is after today.');
    expect(await everything(db)).toEqual(before);
  });

  it('criterion 5: a summary over 2000 characters is refused and 2000 is accepted', async () => {
    const db = await emptyDb();
    const { id } = await createAppointment(
      db,
      input({ scheduleFrom: day(-1) }),
    );
    const visit = await visitOn(db, id, day(-1));

    const refused = await refusal(
      logAppointmentOutcome(db, visit.id, null, 'x'.repeat(2001)),
    );
    expect(refused.code).toBe('BAD_USER_INPUT');
    expect(
      (await logAppointmentOutcome(db, visit.id, null, 'x'.repeat(2000)))
        .visitSummary,
    ).toHaveLength(2000);
  });
});

describe('prep notes', () => {
  it('criterion 6: a note is kept on that visit only, on a past visit too, trimmed, and it never changes "logged"', async () => {
    const db = await emptyDb();
    const series = await createAppointment(
      db,
      input({
        scheduleFrom: day(-14),
        notes: 'Series default',
        repeat: { frequency: 'WEEKLY', interval: 1, weekdays: ['SATURDAY'] },
      }),
    );
    const past = await visitOn(db, series.id, day(-7));
    const future = await visitOn(db, series.id, day(7));

    const set = await setAppointmentPrepNotes(db, future.id, '  Bring list  ');
    expect(set).toMatchObject({
      id: future.id,
      prepNotes: 'Bring list',
      logged: false,
    });
    expect(
      await setAppointmentPrepNotes(db, past.id, 'Ask about the mask'),
    ).toMatchObject({ prepNotes: 'Ask about the mask', logged: false });

    const notes = await db.all<{ date: string; prep_notes: string | null }>(
      'SELECT date, prep_notes FROM appointment_occurrences WHERE prep_notes IS NOT NULL ORDER BY date',
    );
    expect(notes).toEqual([
      { date: day(-7), prep_notes: 'Ask about the mask' },
      { date: day(7), prep_notes: 'Bring list' },
    ]);
    // The series' own notes are untouched, and a past visit with only a note still needs an
    // outcome.
    expect(
      (await db.get<{ notes: string }>('SELECT notes FROM appointments'))!
        .notes,
    ).toBe('Series default');
    expect((await getPastAppointmentOccurrences(db))[0]).toMatchObject({
      date: day(-7),
      prepNotes: 'Ask about the mask',
      needsOutcome: true,
      logged: false,
    });
    expect(await getVisitsNeedingOutcomeCount(db)).toBe(2);

    // Blank clears it to NULL, never an empty string.
    expect(await setAppointmentPrepNotes(db, future.id, '  ')).toMatchObject({
      prepNotes: null,
    });
    expect((await visitOn(db, series.id, day(7))).prep_notes).toBeNull();
  });

  it('criterion 6: a note over 2000 characters is refused and 2000 is accepted', async () => {
    const db = await emptyDb();
    const { id } = await createAppointment(db, input());
    const visit = await visitOn(db, id, day(3));

    expect(
      (await refusal(setAppointmentPrepNotes(db, visit.id, 'x'.repeat(2001))))
        .code,
    ).toBe('BAD_USER_INPUT');
    expect(
      (await setAppointmentPrepNotes(db, visit.id, 'x'.repeat(2000))).prepNotes,
    ).toHaveLength(2000);
  });
});

describe('editing a series (the dev seed)', () => {
  // The seed's weekly Physical Therapy: Fridays at 14:00 from five weeks back; logged past visits;
  // prep notes on the next two Fridays.
  async function physicalTherapy(db: LocalDb) {
    const id = await idOfTitle(db, 'Physical Therapy');
    const row = (await db.get<{
      schedule_from: string;
      repeat_ends_on: string;
    }>('SELECT * FROM appointments WHERE id = ?', [id]))!;
    const form = input({
      title: 'Physical Therapy',
      notes: 'Home exercise program review.',
      scheduleFrom: row.schedule_from,
      timeOfDay: '14:00',
      providerName: 'Sarah Kim, PT, DPT',
      location: 'Telehealth',
      modality: 'TELEHEALTH',
      repeat: {
        frequency: 'WEEKLY',
        interval: 1,
        weekdays: ['FRIDAY'],
        endsOn: row.repeat_ends_on,
      },
    });
    return { id, form };
  }

  it('criterion 7: a new time keeps logged past visits and their notes, moves future unlogged visits, and the preview names the first changed day', async () => {
    const db = await seededDb();
    const { id, form } = await physicalTherapy(db);
    const pastBefore = await visitsOf(db, id, `date < '${TODAY}'`);
    const notedBefore = (await visitsOf(db, id)).filter((v) => v.prep_notes);
    expect(notedBefore).toHaveLength(2);
    await setAppointmentPrepNotes(db, pastBefore[0]!.id, 'Past note');

    const edited = { ...form, timeOfDay: '15:30' };
    const preview = await previewAppointmentChange(db, id, edited);
    expect(preview.firstChangedDate).toBe(notedBefore[0]!.date);
    expect(preview.backfillFrom).toBeNull();
    expect(await visitOn(db, id, notedBefore[0]!.date)).toMatchObject({
      time_of_day: '14:00',
    });

    const saved = await updateAppointment(db, id, edited);
    expect(saved).toMatchObject({ id, timeOfDay: '15:30' });

    // Past visits: untouched, with their outcomes, summary and notes.
    const pastAfter = await visitsOf(db, id, `date < '${TODAY}'`);
    expect(pastAfter).toHaveLength(pastBefore.length);
    expect(pastAfter.map((v) => v.time_of_day)).toEqual(
      pastBefore.map((v) => v.time_of_day),
    );
    expect(pastAfter.map((v) => v.outcome)).toEqual(
      pastBefore.map((v) => v.outcome),
    );
    expect(pastAfter.map((v) => v.visit_summary)).toEqual(
      pastBefore.map((v) => v.visit_summary),
    );
    expect(pastAfter[0]!.prep_notes).toBe('Past note');
    // Future visits: the new time, and the two notes are on the replaced visits of the same dates.
    const future = await visitsOf(db, id, `date >= '${TODAY}'`);
    expect(future.length).toBeGreaterThan(5);
    expect(future.every((v) => v.time_of_day === '15:30')).toBe(true);
    expect(future.filter((v) => v.prep_notes).map((v) => v.date)).toEqual(
      notedBefore.map((v) => v.date),
    );
    // Nothing doubled: one row per Friday.
    const dates = (await visitsOf(db, id)).map((v) => v.date);
    expect(new Set(dates).size).toBe(dates.length);
  });

  it('criterion 11: prep notes of a deleted visit move to the first new visit, as the preview says, and are deleted when none is left', async () => {
    const db = await emptyDb();
    const series = await createAppointment(
      db,
      input({
        scheduleFrom: day(1),
        repeat: { frequency: 'DAILY', interval: 2 },
      }),
    );
    // Visits on days 1, 3, 5, ...; the one on day 3 carries a note.
    await setAppointmentPrepNotes(
      db,
      (await visitOn(db, series.id, day(3))).id,
      'Bring list',
    );

    // Every 3 days instead of every 2: day 3 is no longer a visit.
    const edited = input({
      scheduleFrom: day(1),
      repeat: { frequency: 'DAILY', interval: 3 },
    });
    const preview = await previewAppointmentChange(db, series.id, edited);
    expect(preview.prepNotesMoves).toHaveLength(1);
    expect(preview.prepNotesMoves[0]!.fromDate).toBe(day(3));
    expect(preview.prepNotesMoves[0]!.toDate).not.toBeNull();

    await updateAppointment(db, series.id, edited);
    const noted = await visitsOf(db, series.id, 'prep_notes IS NOT NULL');
    expect(noted.map((v) => [v.date, v.prep_notes])).toEqual([
      [preview.prepNotesMoves[0]!.toDate, 'Bring list'],
    ]);
  });

  it('criterion 7: when an edit leaves no visit, the prep notes go with the deleted rows', async () => {
    const db = await emptyDb();
    const running = input({
      scheduleFrom: day(-3),
      repeat: { frequency: 'DAILY', interval: 1, endsOn: day(2) },
    });
    const series = await createAppointment(db, running);
    await setAppointmentPrepNotes(
      db,
      (await visitOn(db, series.id, day(1))).id,
      'Bring list',
    );

    const ended = {
      ...running,
      repeat: { frequency: 'DAILY' as const, interval: 1, endsOn: day(-1) },
    };
    const preview = await previewAppointmentChange(db, series.id, ended);
    expect(preview.nextOccurrence).toBeNull();
    expect(preview.prepNotesMoves).toEqual([
      { fromDate: day(1), toDate: null },
    ]);

    await updateAppointment(db, series.id, ended);
    expect(await visitsOf(db, series.id, `date >= '${TODAY}'`)).toEqual([]);
    expect(
      await count(db, 'appointment_occurrences', 'prep_notes IS NOT NULL'),
    ).toBe(0);
  });

  it('criterion 7: a logged visit today stays, and the change starts tomorrow', async () => {
    const db = await emptyDb();
    const series = await createAppointment(
      db,
      input({
        scheduleFrom: day(0),
        repeat: { frequency: 'DAILY', interval: 1 },
      }),
    );
    await logAppointmentOutcome(
      db,
      (await visitOn(db, series.id, day(0))).id,
      'ATTENDED',
      null,
    );

    const edited = input({
      scheduleFrom: day(0),
      timeOfDay: '16:00',
      repeat: { frequency: 'DAILY', interval: 1 },
    });
    const preview = await previewAppointmentChange(db, series.id, edited);
    expect(preview.today).toMatchObject({
      date: day(0),
      logged: true,
      change: 'KEPT_LOGGED',
    });
    expect(preview.firstChangedDate).toBe(day(1));

    await updateAppointment(db, series.id, edited);
    expect((await visitOn(db, series.id, day(0))).time_of_day).toBe('10:00');
    expect((await visitOn(db, series.id, day(1))).time_of_day).toBe('16:00');
  });

  it("a labels-only edit keeps the visits' ids", async () => {
    const db = await emptyDb();
    const series = await createAppointment(
      db,
      input({
        scheduleFrom: day(1),
        repeat: { frequency: 'DAILY', interval: 1, occurrenceCount: 5 },
      }),
    );
    const before = await visitsOf(db, series.id);

    const preview = await previewAppointmentChange(
      db,
      series.id,
      input({
        title: 'Renamed',
        scheduleFrom: day(1),
        repeat: { frequency: 'DAILY', interval: 1, occurrenceCount: 5 },
      }),
    );
    expect(preview.firstChangedDate).toBeNull();
    await updateAppointment(
      db,
      series.id,
      input({
        title: 'Renamed',
        scheduleFrom: day(1),
        repeat: { frequency: 'DAILY', interval: 1, occurrenceCount: 5 },
      }),
    );

    expect((await visitsOf(db, series.id)).map((v) => v.id)).toEqual(
      before.map((v) => v.id),
    );
    expect((await getUpcomingAppointments(db))[0]!.appointment.title).toBe(
      'Renamed',
    );
  });
});

describe('failure and refusal', () => {
  it('criterion 11: a failing write rolls the whole save back, on an add and on an edit', async () => {
    const db = await seededDb();
    const before = await everything(db);

    const add = failingOn(db, /INSERT INTO appointment_occurrences/);
    expect(
      (
        await refusal(
          createAppointment(
            add,
            input({
              repeat: { frequency: 'DAILY', interval: 1, occurrenceCount: 3 },
            }),
          ),
        )
      ).code,
    ).toBe('INTERNAL');
    expect(await everything(db)).toEqual(before);

    const id = await idOfTitle(db, 'Physical Therapy');
    const form = input({
      title: 'Physical Therapy',
      scheduleFrom: (await db.get<{ schedule_from: string }>(
        'SELECT schedule_from FROM appointments WHERE id = ?',
        [id],
      ))!.schedule_from,
      timeOfDay: '15:30',
      repeat: { frequency: 'WEEKLY', interval: 1, weekdays: ['FRIDAY'] },
    });
    const edit = failingOn(db, /INSERT INTO appointment_occurrences/);
    expect((await refusal(updateAppointment(edit, id, form))).code).toBe(
      'INTERNAL',
    );
    expect(await everything(db)).toEqual(before);
  });

  it('criterion 11: a failing read-back of the saved record rolls the add back, so a retry cannot store it twice', async () => {
    const db = await emptyDb();

    const failing = failingReadBack(db, /FROM appointments WHERE id/);
    await refusal(createAppointment(failing, input()));

    expect(await count(db, 'appointments')).toBe(0);
    expect(await count(db, 'appointment_occurrences')).toBe(0);
    await createAppointment(db, input());
    expect(await count(db, 'appointments')).toBe(1);
  });

  it('criterion 11: a failing log or prep-note write changes nothing', async () => {
    const db = await emptyDb();
    const { id } = await createAppointment(
      db,
      input({ scheduleFrom: day(-1) }),
    );
    const visit = await visitOn(db, id, day(-1));
    const before = await everything(db);

    expect(
      (
        await refusal(
          logAppointmentOutcome(
            failingOn(db, /UPDATE appointment_occurrences/),
            visit.id,
            'ATTENDED',
            'x',
          ),
        )
      ).code,
    ).toBe('INTERNAL');
    expect(
      (
        await refusal(
          setAppointmentPrepNotes(
            failingOn(db, /UPDATE appointment_occurrences/),
            visit.id,
            'x',
          ),
        )
      ).code,
    ).toBe('INTERNAL');
    expect(await everything(db)).toEqual(before);
  });

  it('criterion 11: a malformed or unknown id is NOT_FOUND on every call that takes one', async () => {
    const db = await emptyDb();
    const unknown = '11111111-1111-4111-8111-111111111111';

    for (const id of ['not-an-id', '', unknown]) {
      expect((await refusal(updateAppointment(db, id, input()))).code).toBe(
        'NOT_FOUND',
      );
      expect(
        (await refusal(previewAppointmentChange(db, id, input()))).code,
      ).toBe('NOT_FOUND');
      expect(
        (await refusal(logAppointmentOutcome(db, id, 'ATTENDED', null))).code,
      ).toBe('NOT_FOUND');
      expect((await refusal(setAppointmentPrepNotes(db, id, 'x'))).code).toBe(
        'NOT_FOUND',
      );
    }
    // An unknown id is NOT_FOUND before the input is looked at (as in the service).
    expect(
      (
        await refusal(
          updateAppointment(
            db,
            unknown,
            input({
              scheduleFrom: day(-400),
              repeat: { frequency: 'DAILY', interval: 1 },
            }),
          ),
        )
      ).code,
    ).toBe('NOT_FOUND');
  });
});

describe('ids', () => {
  it('R-L34: isUuid accepts a row id and nothing else', () => {
    expect(isUuid('00000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isUuid('11111111-1111-4111-8111-111111111111')).toBe(true);
    expect(isUuid('not-an-id')).toBe(false);
    expect(isUuid('')).toBe(false);
    expect(isUuid("1' OR '1'='1")).toBe(false);
  });
});
