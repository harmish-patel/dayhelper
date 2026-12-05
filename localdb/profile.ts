// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  assertPatientProfileDates,
  normalizePatientProfileInput,
  type CarePartnerRelation,
  type PatientProfileInput,
} from '@alsli-lite/shared/dist/profile/patientProfile';

import { localToday, nowIso } from './clock';
import { LocalDataError, toLocalDataError } from './errors';
import { newId } from './ids';
import type { LocalDb } from './sqlite';

// The patient as the data layer hands it out: GraphQL field names, like the connected app's
// `myPatient`.
export type PatientRecord = {
  id: string;
  name: string;
  dateOfBirth: string | null;
  diagnosisYearMonth: string | null;
  underEvaluation: boolean;
  physicianName: string | null;
  careCenterName: string | null;
  physicianPhone: string | null;
  carePartnerName: string | null;
  carePartnerRelation: CarePartnerRelation | null;
};

type PatientRow = {
  id: string;
  name: string;
  date_of_birth: string | null;
  diagnosis_year_month: string | null;
  under_evaluation: number;
  physician_name: string | null;
  care_center_name: string | null;
  physician_phone: string | null;
  care_partner_name: string | null;
  care_partner_relation: CarePartnerRelation | null;
};

// The tables a write of the patient changes (store.ts re-runs the readers of these).
export const PATIENT_TABLES = ['patient'] as const;

// The one patient, or null before the first launch's setup. The gate of the app is "a row exists".
export async function getPatient(db: LocalDb): Promise<PatientRecord | null> {
  const row = await db.get<PatientRow>('SELECT * FROM patient');
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    dateOfBirth: row.date_of_birth,
    diagnosisYearMonth: row.diagnosis_year_month,
    underEvaluation: row.under_evaluation === 1,
    physicianName: row.physician_name,
    careCenterName: row.care_center_name,
    physicianPhone: row.physician_phone,
    carePartnerName: row.care_partner_name,
    carePartnerRelation: row.care_partner_relation,
  };
}

// First launch's "Create profile": the single `patient` row and nothing else (no ALSFRS-R entry,
// no sample data). The rules are shared's: the name trimmed and required, the care partner
// relation only with a care partner name, the diagnosis month only when not under evaluation, no
// date after the phone's today. A refusal is a BAD_USER_INPUT with shared's message; nothing is
// written then.
export async function createPatientProfile(
  db: LocalDb,
  input: PatientProfileInput,
): Promise<PatientRecord> {
  try {
    const profile = normalizePatientProfileInput(input);
    assertPatientProfileDates(profile, localToday());

    const id = newId();
    const now = nowIso();
    await db.transaction(async (tx) => {
      if (await tx.get('SELECT 1 AS present FROM patient')) {
        throw new LocalDataError(
          'BAD_USER_INPUT',
          'A care profile already exists on this phone.',
        );
      }
      await tx.run(
        `INSERT INTO patient (
           id, name, date_of_birth, diagnosis_year_month, under_evaluation,
           physician_name, care_center_name, physician_phone,
           care_partner_name, care_partner_relation, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          profile.name,
          profile.dateOfBirth,
          profile.diagnosisYearMonth,
          profile.underEvaluation ? 1 : 0,
          profile.physicianName,
          profile.careCenterName,
          profile.physicianPhone,
          profile.carePartnerName,
          profile.carePartnerRelation,
          now,
          now,
        ],
      );
    });
    const created = await getPatient(db);
    if (!created) throw new Error('The profile was not saved');
    return created;
  } catch (error) {
    throw toLocalDataError(error);
  }
}
