import { normalizePatientProfileInput } from '@alsli-lite/shared/dist/profile/patientProfile';
import { InvalidInputError } from '@alsli-lite/shared/dist/date/errors';

import { migrate } from './migrate';
import { openDatabase } from './expoSqlite';
import { photoFiles } from './expoFiles';
import { createPatientProfile, getPatient } from './profile';
import { LocalDataError, toLocalDataError } from './errors';
import type { LocalDb } from './sqlite';
import { assertPatientProfileDates } from '@alsli-lite/shared/dist/profile/patientProfile';
import { toPatientProfileInput } from '../features/profile/hooks/patientProfileInput';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';

// 5 December 2026 (TEST_NOW).
const TODAY = '2026-12-05';

async function freshDb(): Promise<LocalDb> {
  resetLocalDataForTests();
  const db = await openDatabase('profile.db');
  await migrate(db);
  return db;
}

async function rowCounts(db: LocalDb) {
  const tables = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  const out: Record<string, number> = {};
  for (const { name } of tables) {
    out[name] = (await db.get<{ n: number }>(
      `SELECT count(*) AS n FROM ${name}`,
    ))!.n;
  }
  return out;
}

afterAll(restoreLocalClock);

describe('createPatientProfile', () => {
  it('criterion 4: writes the single patient row and no other record', async () => {
    const db = await freshDb();

    const created = await createPatientProfile(db, photoFiles, {
      name: '  David Morales ',
    });

    expect(created).toMatchObject({
      id: '00000000-0000-4000-8000-000000000001',
      name: 'David Morales',
      dateOfBirth: null,
      underEvaluation: false,
      carePartnerName: null,
    });
    expect(await getPatient(db)).toEqual(created);
    const counts = await rowCounts(db);
    const { patient, ...others } = counts;
    expect(patient).toBe(1);
    expect(Object.values(others).every((n) => n === 0)).toBe(true);
    const row = await db.get<{ created_at: string; updated_at: string }>(
      'SELECT created_at, updated_at FROM patient',
    );
    expect(row?.created_at).toBe(new Date(2026, 11, 5, 12).toISOString());
    expect(row?.updated_at).toBe(row?.created_at);
  });

  it('getPatient is null before the profile exists', async () => {
    expect(await getPatient(await freshDb())).toBeNull();
  });

  it('criterion 7: a date of birth after today is refused with the shared rule message and nothing is created', async () => {
    const db = await freshDb();
    let expected = '';
    try {
      assertPatientProfileDates(
        { dateOfBirth: '2026-12-06', diagnosisYearMonth: null },
        TODAY,
      );
    } catch (error) {
      expected = (error as InvalidInputError).message;
    }
    expect(expected).toBe('The date of birth cannot be in the future.');

    const refusal = createPatientProfile(db, photoFiles, {
      name: 'Ann',
      dateOfBirth: '2026-12-06',
    });

    await expect(refusal).rejects.toMatchObject({
      code: 'BAD_USER_INPUT',
      message: expected,
    });
    expect((await rowCounts(db)).patient).toBe(0);
  });

  it('refuses a diagnosis month after this month and writes nothing', async () => {
    const db = await freshDb();
    await expect(
      createPatientProfile(db, photoFiles, {
        name: 'Ann',
        diagnosisYearMonth: '2027-01',
      }),
    ).rejects.toMatchObject({ code: 'BAD_USER_INPUT' });
    expect((await rowCounts(db)).patient).toBe(0);
  });

  it('accepts today as a date of birth and this month as the diagnosis month', async () => {
    const db = await freshDb();
    const created = await createPatientProfile(db, photoFiles, {
      name: 'Ann',
      dateOfBirth: TODAY,
      diagnosisYearMonth: '2026-12',
    });
    expect(created.dateOfBirth).toBe(TODAY);
    expect(created.diagnosisYearMonth).toBe('2026-12');
  });

  it('a second profile is refused (one patient only) and leaves the first alone', async () => {
    const db = await freshDb();
    await createPatientProfile(db, photoFiles, { name: 'First' });
    await expect(
      createPatientProfile(db, photoFiles, { name: 'Second' }),
    ).rejects.toBeInstanceOf(LocalDataError);
    expect((await getPatient(db))?.name).toBe('First');
  });
});

// The same rules the connected Profile edit enforces (R-L27, R-L32, R-L34, R-L35): the connected
// sheet sends toPatientProfileInput(form) and the server runs shared's normalizer and date check;
// the local data layer runs the same two functions. Same forms, same accept/refuse, same values.
describe('criterion 11: the setup rules match the connected Profile edit', () => {
  const base = {
    name: 'Pat',
    dateOfBirth: null,
    diagnosisYear: null,
    diagnosisMonth: null,
    underEvaluation: false,
    physicianName: '',
    careCenterName: '',
    physicianPhone: '',
    carePartnerName: '',
    carePartnerRelation: 'SPOUSE_PARTNER' as const,
  };
  const forms = {
    'a padded name is trimmed': { ...base, name: '   Pat Lee  ' },
    'a blank name is refused': { ...base, name: '   ' },
    'a month with a year is kept': {
      ...base,
      diagnosisYear: '2024',
      diagnosisMonth: '06',
    },
    'under evaluation drops the month': {
      ...base,
      underEvaluation: true,
      diagnosisYear: '2024',
      diagnosisMonth: '06',
    },
    'a year without a month is no diagnosis': {
      ...base,
      diagnosisYear: '2024',
    },
    'the relation is kept with a care partner name': {
      ...base,
      carePartnerName: ' Sam ',
      carePartnerRelation: 'FAMILY_MEMBER' as const,
    },
    'the relation is dropped without a care partner name': {
      ...base,
      carePartnerRelation: 'FAMILY_MEMBER' as const,
    },
    'a future date of birth is refused': { ...base, dateOfBirth: '2026-12-06' },
    'a future diagnosis month is refused': {
      ...base,
      diagnosisYear: '2026',
      diagnosisMonth: '12',
      dateOfBirth: null,
    },
  };

  // The connected path: the form through toPatientProfileInput, then the server's two rules.
  function connectedOutcome(form: (typeof forms)[keyof typeof forms]) {
    try {
      const profile = normalizePatientProfileInput(toPatientProfileInput(form));
      assertPatientProfileDates(profile, TODAY);
      return { accepted: profile } as const;
    } catch (error) {
      return { refused: (error as InvalidInputError).message } as const;
    }
  }

  it.each(Object.entries(forms))('%s', async (_name, form) => {
    const db = await freshDb();
    const expected = connectedOutcome(form);

    const local = await (async () => {
      try {
        const patient = await createPatientProfile(
          db,
          photoFiles,
          toPatientProfileInput(form),
        );
        return { accepted: patient } as const;
      } catch (error) {
        const refused = toLocalDataError(error);
        return { refused: refused.message, code: refused.code } as const;
      }
    })();

    if ('refused' in expected) {
      expect(local).toMatchObject({
        refused: expected.refused,
        code: 'BAD_USER_INPUT',
      });
      expect((await rowCounts(db)).patient).toBe(0);
    } else {
      expect(local).toHaveProperty('accepted');
      expect(local.accepted).toMatchObject({
        name: expected.accepted.name,
        dateOfBirth: expected.accepted.dateOfBirth,
        diagnosisYearMonth: expected.accepted.diagnosisYearMonth,
        underEvaluation: expected.accepted.underEvaluation,
        carePartnerName: expected.accepted.carePartnerName,
        carePartnerRelation: expected.accepted.carePartnerRelation,
      });
    }
  });
});
