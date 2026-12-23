import { OLD_MEDICAL_EXAMPLES } from '../scripts/check-names';
import { addDays } from '../shared/rules/date/calendar';
import { normalizeJournalEntryInput } from '../shared/rules/journal/reflection';
import { normalizeMedicationNote } from '../shared/rules/medication/dayNote';
import { normalizePrepNotes } from '../shared/rules/occurrence/prepNotes';
import { normalizeSessionNote } from '../shared/rules/occurrence/sessionNote';
import { normalizeVisitSummary } from '../shared/rules/occurrence/visitSummary';
import { normalizePatientProfileInput } from '../shared/rules/profile/patientProfile';

import { setNowForTests } from './clock';
import { getJournalDayView } from './dayView';
import { openDatabase } from './expoSqlite';
import { migrate } from './migrate';
import { dumpDatabase } from './dump';
import { DEV_SEED_TABLES, loadDevSeed } from './devSeed';
import { createPatientProfile } from './profile';
import { photoFiles } from './expoFiles';
import type { LocalDb } from './sqlite';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';

// 5 December 2026 (TEST_NOW).
const TODAY = '2026-12-05';

async function freshDb(): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase('devseed.db');
  await migrate(db);
  return db;
}

async function count(db: LocalDb, table: string, where = '1 = 1') {
  return (await db.get<{ n: number }>(
    `SELECT count(*) AS n FROM ${table} WHERE ${where}`,
  ))!.n;
}

// A db whose Nth statement inside a transaction throws.
function failingOn(db: LocalDb, nth: number): LocalDb {
  let calls = 0;
  const wrap = (tx: LocalDb): LocalDb => ({
    ...tx,
    run: async (sql, params) => {
      if (++calls === nth) throw new Error('disk full');
      return tx.run(sql, params);
    },
  });
  return { ...db, transaction: (fn) => db.transaction((tx) => fn(wrap(tx))) };
}

afterAll(restoreLocalClock);

describe('loadDevSeed', () => {
  it('an empty app gets the demo person with her details, physician, care center and care partner', async () => {
    const db = await freshDb();

    expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'loaded' });

    expect(await db.get('SELECT * FROM profile')).toMatchObject({
      name: 'Juniper Fernsby',
      date_of_birth: '1958-03-14',
      physician_name: 'Dr. Marlow Ashby',
      care_center_name: 'Quillmoor Health Center',
      physician_phone: '+1 (555) 555-0142',
      care_partner_name: 'Rowan Fernsby',
      care_partner_relation: 'SPOUSE_PARTNER',
      photo_file: null,
    });
    expect(await count(db, 'profile')).toBe(1);
  });

  it('four medications, past taken and missed doses', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const names = await db.all<{ name: string }>(
      'SELECT name FROM medications ORDER BY name',
    );
    expect(names.map((m) => m.name)).toEqual([
      'Calcium',
      'Fish Oil',
      'Melatonin',
      'Vitamin D3',
    ]);
    // Past doses: taken except the five missed; nothing ticked from today on.
    expect(
      await count(
        db,
        'medication_doses',
        `date < '${TODAY}' AND taken_at IS NULL`,
      ),
    ).toBe(5);
    expect(
      await count(
        db,
        'medication_doses',
        `date < '${TODAY}' AND taken_at IS NOT NULL`,
      ),
    ).toBeGreaterThan(1000);
    expect(
      await count(
        db,
        'medication_doses',
        `date >= '${TODAY}' AND taken_at IS NOT NULL`,
      ),
    ).toBe(0);
    // Rows run at least 90 days past today for every medication.
    for (const { id } of await db.all<{ id: string }>(
      'SELECT id FROM medications',
    )) {
      expect(
        await count(
          db,
          'medication_doses',
          `medication_id = '${id}' AND date >= '${addDays(TODAY, 90)}'`,
        ),
      ).toBeGreaterThan(0);
    }
  });

  it('the weekly class has logged past visits and prep notes; other visits exist', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const pt = (await db.get<{ id: string; repeat_weekdays: number }>(
      "SELECT id, repeat_weekdays FROM appointments WHERE title = 'Yoga Class'",
    ))!;
    expect(pt.repeat_weekdays).toBe(1 << 5);
    const visits = await db.all<{
      date: string;
      outcome: string | null;
      visit_summary: string | null;
      prep_notes: string | null;
    }>(
      'SELECT * FROM appointment_occurrences WHERE appointment_id = ? ORDER BY date',
      [pt.id],
    );
    const past = visits.filter((v) => v.date < TODAY);
    expect(past.length).toBeGreaterThanOrEqual(4);
    expect(past.every((v) => v.outcome === 'attended')).toBe(true);
    expect(past.filter((v) => v.visit_summary).length).toBe(3);
    expect(visits.filter((v) => v.prep_notes).length).toBe(2);
    expect(visits.filter((v) => v.date >= TODAY && v.outcome).length).toBe(0);
    expect(await count(db, 'appointments')).toBe(7);
    expect(
      await count(
        db,
        'appointment_occurrences',
        "outcome IS NOT NULL AND date >= '2026-12-05'",
      ),
    ).toBe(0);
  });

  it('four routines with done and skipped past sessions, nothing logged from today', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    expect(await count(db, 'care_routines')).toBe(4);
    expect(
      await count(
        db,
        'care_routine_occurrences',
        `date < '${TODAY}' AND done = 1`,
      ),
    ).toBeGreaterThan(100);
    expect(
      await count(
        db,
        'care_routine_occurrences',
        `date < '${TODAY}' AND done = 0 AND note IS NOT NULL`,
      ),
    ).toBe(2);
    expect(
      await count(
        db,
        'care_routine_occurrences',
        `date >= '${TODAY}' AND (done = 1 OR note IS NOT NULL)`,
      ),
    ).toBe(0);
  });

  it('a few past reflections, none after today', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    expect(await count(db, 'journal_entries')).toBe(4);
    expect(await count(db, 'journal_entries', `entry_date >= '${TODAY}'`)).toBe(
      0,
    );
  });

  it('every seeded row passes its normaliser unchanged, and the database is sound', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const patient = (await db.get<Record<string, string | number | null>>(
      'SELECT * FROM profile',
    ))!;
    expect(
      normalizePatientProfileInput({
        name: patient.name,
        dateOfBirth: patient.date_of_birth,
        physicianName: patient.physician_name,
        careCenterName: patient.care_center_name,
        physicianPhone: patient.physician_phone,
        carePartnerName: patient.care_partner_name,
        carePartnerRelation: patient.care_partner_relation,
      }),
    ).toMatchObject({
      name: patient.name,
      physicianName: patient.physician_name,
    });

    for (const r of await db.all<{ note: string }>(
      'SELECT note FROM medication_day_notes',
    )) {
      expect(normalizeMedicationNote(r.note)).toBe(r.note);
    }
    for (const r of await db.all<Record<string, string | null>>(
      'SELECT visit_summary, prep_notes FROM appointment_occurrences',
    )) {
      if (r.visit_summary) {
        expect(normalizeVisitSummary(r.visit_summary)).toBe(r.visit_summary);
      }
      if (r.prep_notes) {
        expect(normalizePrepNotes(r.prep_notes)).toBe(r.prep_notes);
      }
    }
    for (const r of await db.all<{ note: string }>(
      'SELECT note FROM care_routine_occurrences WHERE note IS NOT NULL',
    )) {
      expect(normalizeSessionNote(r.note)).toBe(r.note);
    }
    for (const r of await db.all<Record<string, any>>(
      'SELECT * FROM journal_entries',
    )) {
      const input = {
        feeling: String(r.overall_feeling).toUpperCase() as 'GOOD',
        note: r.notes,
        energy: r.energy_level,
        symptoms: JSON.parse(r.symptoms),
        topics: JSON.parse(r.topics),
      };
      expect(normalizeJournalEntryInput(input)).toEqual(input);
    }

    expect(await db.all('PRAGMA foreign_key_check')).toEqual([]);
    expect(await db.get('PRAGMA quick_check')).toEqual({ quick_check: 'ok' });
  });

  it('a profile row already there refuses the seed and changes nothing', async () => {
    const db = await freshDb();
    await createPatientProfile(db, photoFiles, { name: 'David Morales' });
    const before = await dumpDatabase(db);

    expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'refused' });

    expect(await dumpDatabase(db)).toEqual(before);
  });

  it('running it twice loads once and the second run changes nothing', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);
    const after = await dumpDatabase(db);

    expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'refused' });

    expect(await dumpDatabase(db)).toEqual(after);
  });

  it.each([1, 2, 12, 60])(
    'a failure at statement %i writes nothing',
    async (nth) => {
      const db = await freshDb();

      await expect(loadDevSeed(failingOn(db, nth), TODAY)).rejects.toThrow(
        'disk full',
      );

      for (const table of DEV_SEED_TABLES) {
        expect(await count(db, table)).toBe(0);
      }
    },
  );

  it('a failure at the very last statement writes nothing', async () => {
    const counter = await freshDb();
    let total = 0;
    await loadDevSeed(
      {
        ...counter,
        transaction: (fn) =>
          counter.transaction((tx) =>
            fn({
              ...tx,
              run: async (sql, params) => {
                total += 1;
                return tx.run(sql, params);
              },
            }),
          ),
      },
      TODAY,
    );
    const db = await freshDb();

    await expect(loadDevSeed(failingOn(db, total), TODAY)).rejects.toThrow(
      'disk full',
    );

    for (const table of DEV_SEED_TABLES) {
      expect(await count(db, table)).toBe(0);
    }
  });

  it('declares all ten tables for store.write', () => {
    expect(DEV_SEED_TABLES).toHaveLength(10);
  });

  it('loads on a later day than the one the tests were written on (every planner takes the clock)', async () => {
    const db = await freshDb();
    setNowForTests(() => new Date('2027-03-01T10:00:00'));
    try {
      expect(await loadDevSeed(db, '2027-03-01')).toEqual({ status: 'loaded' });
    } finally {
      restoreLocalClock();
    }
  });

  it('taken_at is the real UTC instant of the local dose time', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);
    const row = (await db.get<{
      date: string;
      time_of_day: string;
      taken_at: string;
    }>(
      `SELECT date, time_of_day, taken_at FROM medication_doses WHERE taken_at IS NOT NULL LIMIT 1`,
    ))!;
    expect(row.taken_at).toBe(
      new Date(`${row.date}T${row.time_of_day}:00`).toISOString(),
    );
  });

  it('refuses when any seeded table has rows, not only the profile', async () => {
    const db = await freshDb();
    await db.run(
      `INSERT INTO journal_entries (id, entry_date, overall_feeling, created_at, updated_at) VALUES ('x', '2026-01-01', 'good', 'a', 'a')`,
    );
    expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'refused' });
    expect(await count(db, 'profile')).toBe(0);
  });

  it('the demo seed contains no real institution, doctor name, phone number or drug instruction', async () => {
    const db = await freshDb();
    expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'loaded' });

    const text = JSON.stringify((await dumpDatabase(db)).tables).toLowerCase();
    const banned = [
      'stanford',
      'riverbend',
      'osei',
      'tanaka',
      'amara',
      'keiko',
      '(650)',
      '723-4000',
      'do not stop',
      'hour before',
      '2 hours after',
      '14-day break',
      'next cycle begins',
    ];
    for (const word of banned) {
      expect({ word, found: text.includes(word) }).toEqual({
        word,
        found: false,
      });
    }
  });
});

// Issue #13: the demo data is an everyday life, and it is also what the store screenshots show.
describe('demo data about everyday life (issue #13)', () => {
  it('criterion 1: a person, past, upcoming and repeating appointments, medications and tasks in all four categories', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    expect(await count(db, 'profile')).toBe(1);
    expect(
      await count(db, 'appointment_occurrences', `date < '${TODAY}'`),
    ).toBeGreaterThan(0);
    expect(
      await count(db, 'appointment_occurrences', `date > '${TODAY}'`),
    ).toBeGreaterThan(0);
    expect(
      await count(db, 'appointments', 'repeat_frequency IS NOT NULL'),
    ).toBeGreaterThan(0);
    expect(await count(db, 'medications')).toBeGreaterThan(0);
    const categories = await db.all<{ category: string }>(
      'SELECT DISTINCT category FROM care_routines ORDER BY category',
    );
    expect(categories.map((row) => row.category)).toEqual([
      'errands',
      'health',
      'home',
      'personal',
    ]);
  });

  it.each(['2026-12-05', '2027-03-01'])(
    'criterion 1: journal entries are dated from today (%s), not fixed dates',
    async (today) => {
      const db = await freshDb();
      setNowForTests(() => new Date(`${today}T10:00:00`));
      try {
        await loadDevSeed(db, today);
      } finally {
        restoreLocalClock();
      }

      const entries = await db.all<{ entry_date: string }>(
        'SELECT entry_date FROM journal_entries ORDER BY entry_date DESC',
      );
      expect(entries.map((row) => row.entry_date)).toEqual(
        [-1, -4, -9, -16].map((offset) => addDays(today, offset)),
      );
    },
  );

  it('criterion 2: every phone number is in the reserved fictional range 555-0100 to 555-0199', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const patient = (await db.get<{ physician_phone: string }>(
      'SELECT physician_phone FROM profile',
    ))!;
    expect(patient.physician_phone).toMatch(/555-01\d\d$/);
    // Anything else shaped like a phone number, anywhere in the data.
    const text = JSON.stringify((await dumpDatabase(db)).tables);
    const phones = text.match(/\b\d{3}-\d{4}\b/g)!;
    expect(phones.length).toBeGreaterThan(0);
    for (const phone of phones) expect(phone).toMatch(/^555-01\d\d$/);
  });

  it('criterion 2: the medicines are supplements and over-the-counter items, and no text names an illness', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const medicines = await db.all<{ name: string }>(
      'SELECT name FROM medications ORDER BY name',
    );
    expect(medicines.map((row) => row.name)).toEqual([
      'Calcium',
      'Fish Oil',
      'Melatonin',
      'Vitamin D3',
    ]);
    const text = JSON.stringify((await dumpDatabase(db)).tables);
    expect(text).not.toMatch(/sclerosis|diagnos|disease|symptom log|infusion/i);
    expect(text).not.toMatch(OLD_MEDICAL_EXAMPLES);
  });

  it('criterion 3: each of the seven days before today has an entry or a record in the Journal', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    for (let back = 1; back <= 7; back += 1) {
      const view = await getJournalDayView(db, addDays(TODAY, -back));
      expect(
        view.medications.length +
          view.appointments.length +
          view.careRoutines.length +
          (view.journalEntry ? 1 : 0),
      ).toBeGreaterThan(0);
    }
  });

  const STAMPS = "'a', 'a'";
  it.each([
    [
      'only a profile name',
      `INSERT INTO profile (id, name, created_at, updated_at) VALUES ('x', 'Sol', ${STAMPS})`,
    ],
    [
      'only one journal entry',
      `INSERT INTO journal_entries (id, entry_date, overall_feeling, created_at, updated_at) VALUES ('x', '2026-01-01', 'good', ${STAMPS})`,
    ],
    [
      'only one task',
      `INSERT INTO care_routines (id, title, category, start_date, schedule_from, time_of_day, repeat_frequency, repeat_interval, generated_through, created_at, updated_at) VALUES ('x', 'Water plants', 'home', '2026-01-01', '2026-01-01', '09:00', 'daily', 1, '2026-01-01', ${STAMPS})`,
    ],
  ])(
    'criterion 4: with %s the load is refused and nothing changes',
    async (_, insert) => {
      const db = await freshDb();
      await db.run(insert);
      const before = await dumpDatabase(db);

      expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'refused' });

      expect(await dumpDatabase(db)).toEqual(before);
    },
  );
});

// Issue #18: the data behind the store screenshots shows an ordinary week.
describe('demo data for the screenshots (issue #18)', () => {
  async function seeded() {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);
    return db;
  }

  it('the yoga class is in person at a studio, with a note on each of the latest three classes', async () => {
    const db = await seeded();

    const visits = await db.all<{
      date: string;
      modality: string;
      location: string;
      visit_summary: string | null;
    }>(
      `SELECT o.date, o.modality, o.location, o.visit_summary
         FROM appointment_occurrences o
         JOIN appointments a ON a.id = o.appointment_id
        WHERE a.title = 'Yoga Class' ORDER BY o.date DESC`,
    );
    for (const visit of visits) {
      expect(visit.modality).toBe('in_person');
      expect(visit.location).toBe('Brightwater Yoga Studio, Clover Street');
    }
    const latest = visits.filter((v) => v.date < TODAY).slice(0, 3);
    expect(latest).toHaveLength(3);
    for (const visit of latest) expect(visit.visit_summary).toBeTruthy();
    expect(new Set(latest.map((v) => v.visit_summary)).size).toBe(3);
  });

  it('no appointment is a video visit', async () => {
    const db = await seeded();

    expect(await count(db, 'appointments', "modality = 'telehealth'")).toBe(0);
    expect(
      await count(db, 'appointment_occurrences', "modality = 'telehealth'"),
    ).toBe(0);
    const text = JSON.stringify((await dumpDatabase(db)).tables);
    expect(text).not.toMatch(/telehealth|online|video/i);
  });

  it('the past visit ten days ago is an ordinary one, attended, with no lab wording', async () => {
    const db = await seeded();

    expect(
      await db.get(
        `SELECT a.title, o.outcome, o.visit_summary
           FROM appointment_occurrences o
           JOIN appointments a ON a.id = o.appointment_id
          WHERE o.date = ? AND a.title != 'Yoga Class'`,
        [addDays(TODAY, -10)],
      ),
    ).toEqual({
      title: 'Yearly Hearing Check',
      outcome: 'attended',
      visit_summary:
        'A friendly visit and all was well. Booked the same time next year.',
    });
    const text = JSON.stringify((await dumpDatabase(db)).tables);
    expect(text).not.toMatch(
      /blood|\blab\b|fasting|results|normal limits|panel/i,
    );
  });

  it('no medication has a prescriber', async () => {
    const db = await seeded();

    expect(await count(db, 'medications', 'prescriber IS NOT NULL')).toBe(0);
    expect(await count(db, 'medications')).toBe(4);
  });

  it('every journal entry has text', async () => {
    const db = await seeded();

    expect(
      await count(db, 'journal_entries', "trim(coalesce(notes, '')) = ''"),
    ).toBe(0);
  });

  it('today has no logs', async () => {
    const db = await seeded();

    expect(
      await count(
        db,
        'medication_doses',
        `date = '${TODAY}' AND taken_at IS NOT NULL`,
      ),
    ).toBe(0);
    expect(
      await count(
        db,
        'care_routine_occurrences',
        `date = '${TODAY}' AND (done = 1 OR note IS NOT NULL)`,
      ),
    ).toBe(0);
    expect(
      await count(
        db,
        'appointment_occurrences',
        `date = '${TODAY}' AND (outcome IS NOT NULL OR visit_summary IS NOT NULL)`,
      ),
    ).toBe(0);
    expect(await count(db, 'journal_entries', `entry_date = '${TODAY}'`)).toBe(
      0,
    );
  });
});
