import { weightSummary } from '@alsli-lite/shared/dist/alsfrs/weight';
import {
  functionalAssessmentTotal,
  normalizeFunctionalAssessmentInput,
} from '@alsli-lite/shared/dist/alsfrs/assessment';
import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import { normalizeJournalEntryInput } from '@alsli-lite/shared/dist/journal/reflection';
import { normalizeMedicationNote } from '@alsli-lite/shared/dist/medication/dayNote';
import { normalizePrepNotes } from '@alsli-lite/shared/dist/occurrence/prepNotes';
import { normalizeSessionNote } from '@alsli-lite/shared/dist/occurrence/sessionNote';
import { normalizeVisitSummary } from '@alsli-lite/shared/dist/occurrence/visitSummary';
import { normalizePatientProfileInput } from '@alsli-lite/shared/dist/profile/patientProfile';

import { setNowForTests } from './clock';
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
  it('criterion 1: an empty app gets Margaret Chen with her details, physician, care center and care partner', async () => {
    const db = await freshDb();

    expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'loaded' });

    expect(await db.get('SELECT * FROM patient')).toMatchObject({
      name: 'Margaret Chen',
      date_of_birth: '1958-03-14',
      diagnosis_year_month: '2025-05',
      physician_name: 'Dr. Marlow Ashby',
      care_center_name: 'Quillmoor ALS Center',
      physician_phone: '+1 (555) 010-0142',
      care_partner_name: 'James Chen',
      care_partner_relation: 'SPOUSE_PARTNER',
      condition: 'ALS',
      photo_file: null,
    });
    expect(await count(db, 'patient')).toBe(1);
  });

  it('criterion 2: 10 ALSFRS-R entries over 18 months, latest weight 129.5 lbs, 12 lbs under baseline', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const rows = await db.all<{
      assessment_date: string;
      bulbar: number;
      fine_motor: number;
      gross_motor: number;
      respiratory: number;
      weight_lbs: number | null;
    }>('SELECT * FROM functional_assessments ORDER BY assessment_date');
    expect(rows).toHaveLength(10);
    expect(rows[9]!.assessment_date).toBe(addDays(TODAY, -26));
    expect(rows[0]!.assessment_date).toBe(addDays(TODAY, -566));
    const totals = rows.map((r) =>
      functionalAssessmentTotal({
        bulbar: r.bulbar,
        fineMotor: r.fine_motor,
        grossMotor: r.gross_motor,
        respiratory: r.respiratory,
      }),
    );
    expect(totals).toEqual([42, 40, 37, 35, 33, 30, 28, 26, 24, 22]);
    expect(
      weightSummary(
        rows.map((r) => ({
          assessmentDate: r.assessment_date,
          weightLbs: r.weight_lbs,
        })),
      ),
    ).toEqual({
      currentLbs: 129.5,
      baselineLbs: 141.5,
      changeFromBaselineLbs: -12,
    });
  });

  it('criterion 5: four medications, past taken and missed doses, one past dose change made by the edit rule', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const names = await db.all<{ name: string }>(
      'SELECT name FROM medications ORDER BY name',
    );
    expect(names.map((m) => m.name)).toEqual([
      'Baclofen',
      'Edaravone',
      'Melatonin',
      'Riluzole',
    ]);
    const baclofen = (await db.get<{ id: string; dosage: string }>(
      "SELECT id, dosage FROM medications WHERE name = 'Baclofen'",
    ))!;
    expect(baclofen.dosage).toBe('10 mg');
    const changeDay = addDays(TODAY, -14);
    expect(
      await count(
        db,
        'medication_doses',
        `medication_id = '${baclofen.id}' AND date < '${changeDay}' AND dosage <> '5 mg'`,
      ),
    ).toBe(0);
    expect(
      await count(
        db,
        'medication_doses',
        `medication_id = '${baclofen.id}' AND date >= '${changeDay}' AND dosage <> '10 mg'`,
      ),
    ).toBe(0);
    expect(
      await count(
        db,
        'medication_doses',
        `medication_id = '${baclofen.id}' AND date < '${changeDay}'`,
      ),
    ).toBeGreaterThan(0);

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

  it('criterion 5: the weekly physical-therapy series has logged past visits and prep notes; other visits exist', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);

    const pt = (await db.get<{ id: string; repeat_weekdays: number }>(
      "SELECT id, repeat_weekdays FROM appointments WHERE title = 'Physical Therapy'",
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
    expect(past.filter((v) => v.visit_summary).length).toBe(1);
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

  it('criterion 5: four routines with done and skipped past sessions, nothing logged from today', async () => {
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

  it('criterion 5: a few past reflections, none after today', async () => {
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
      'SELECT * FROM patient',
    ))!;
    expect(
      normalizePatientProfileInput({
        name: patient.name,
        dateOfBirth: patient.date_of_birth,
        diagnosisYearMonth: patient.diagnosis_year_month,
        underEvaluation: patient.under_evaluation === 1,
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

    for (const r of await db.all<Record<string, any>>(
      'SELECT * FROM functional_assessments',
    )) {
      const input = {
        assessmentDate: r.assessment_date,
        bulbar: r.bulbar,
        fineMotor: r.fine_motor,
        grossMotor: r.gross_motor,
        respiratory: r.respiratory,
        visitLabel: r.visit_label,
        notes: r.notes,
        appointmentId: r.appointment_id,
        appointmentDate: r.appointment_date,
        weightLbs: r.weight_lbs,
      };
      expect(normalizeFunctionalAssessmentInput(input)).toEqual(input);
    }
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

  it('criterion 3: a patient row already there refuses the seed and changes nothing', async () => {
    const db = await freshDb();
    await createPatientProfile(db, photoFiles, { name: 'David Morales' });
    const before = await dumpDatabase(db);

    expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'refused' });

    expect(await dumpDatabase(db)).toEqual(before);
  });

  it('criterion 3: running it twice loads once and the second run changes nothing', async () => {
    const db = await freshDb();
    await loadDevSeed(db, TODAY);
    const after = await dumpDatabase(db);

    expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'refused' });

    expect(await dumpDatabase(db)).toEqual(after);
  });

  it.each([1, 2, 12, 60])(
    'criterion 6: a failure at statement %i writes nothing',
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

  it('criterion 6: a failure at the very last statement writes nothing', async () => {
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

  it('declares all eleven tables for store.write', () => {
    expect(DEV_SEED_TABLES).toHaveLength(11);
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

  it('refuses when any seeded table has rows, not only the patient', async () => {
    const db = await freshDb();
    await db.run(
      `INSERT INTO journal_entries (id, entry_date, overall_feeling, created_at, updated_at) VALUES ('x', '2026-01-01', 'good', 'a', 'a')`,
    );
    expect(await loadDevSeed(db, TODAY)).toEqual({ status: 'refused' });
    expect(await count(db, 'patient')).toBe(0);
  });

  it('criterion 1: the demo seed contains no real institution, doctor name, phone number or drug instruction', async () => {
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
