// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  assertPatientProfileDates,
  normalizePatientProfileInput,
  type CarePartnerRelation,
  type NormalizedPatientProfile,
  type PatientProfileInput,
} from '@alsli-lite/shared/dist/profile/patientProfile';

import { localToday, nowIso } from './clock';
import { LocalDataError, toLocalDataError } from './errors';
import { newId } from './ids';
import type { PhotoChange, PhotoFiles } from './photoFiles';
import type { LocalDb, SqlParam } from './sqlite';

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
  // Always "ALS" today; read from the column, so the read shows what is stored.
  condition: string;
  // The photo's file name in the profile folder (photoFiles.ts), or null.
  photoFile: string | null;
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
  condition: string;
  photo_file: string | null;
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
    condition: row.condition,
    photoFile: row.photo_file,
  };
}

// The profile columns an edit writes, in the order of PROFILE_SQL's placeholders. Never
// `photo_file` and never `condition` (R-L27: the avatar is kept on edit, the condition stays "ALS").
function profileParams(profile: NormalizedPatientProfile): SqlParam[] {
  return [
    profile.name,
    profile.dateOfBirth,
    profile.diagnosisYearMonth,
    profile.underEvaluation ? 1 : 0,
    profile.physicianName,
    profile.careCenterName,
    profile.physicianPhone,
    profile.carePartnerName,
    profile.carePartnerRelation,
  ];
}

const PROFILE_SET = `name = ?, date_of_birth = ?, diagnosis_year_month = ?,
  under_evaluation = ?, physician_name = ?, care_center_name = ?, physician_phone = ?,
  care_partner_name = ?, care_partner_relation = ?`;

// Replaces every profile field of the one patient (the service's updatePatientProfile resolver).
// The rules are shared's and run first, so a refusal (BAD_USER_INPUT, shared's own message) writes
// nothing. No patient row is NOT_FOUND. The photo is not touched: see savePatientProfile.
export async function updatePatientProfile(
  db: LocalDb,
  input: PatientProfileInput,
): Promise<PatientRecord> {
  try {
    const profile = normalizePatientProfileInput(input);
    assertPatientProfileDates(profile, localToday());
    await db.transaction(async (tx) => {
      await updateRow(tx, profile, undefined);
    });
    return await readPatient(db);
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Writes the profile and, when `photo` is given, the photo column; returns the previous photo
// name. `photoFile` undefined keeps the column as it is.
async function updateRow(
  tx: LocalDb,
  profile: NormalizedPatientProfile,
  photoFile: string | null | undefined,
): Promise<string | null> {
  const previous = await tx.get<{ photo_file: string | null }>(
    'SELECT photo_file FROM patient',
  );
  if (!previous) {
    throw new LocalDataError('NOT_FOUND', 'No care profile on this phone.');
  }
  const photoSet = photoFile === undefined ? '' : ', photo_file = ?';
  await tx.run(`UPDATE patient SET ${PROFILE_SET}${photoSet}, updated_at = ?`, [
    ...profileParams(profile),
    ...(photoFile === undefined ? [] : [photoFile]),
    nowIso(),
  ]);
  return previous.photo_file;
}

async function readPatient(db: LocalDb): Promise<PatientRecord> {
  const patient = await getPatient(db);
  if (!patient) throw new LocalDataError('NOT_FOUND', 'No care profile.');
  return patient;
}

// The edit sheet's save: the profile and its photo change in ONE commit, with the file work
// ordered so a failure never leaves a picture without a row or a row without its picture
// (section 5.1). The rules run first (a refused profile stores no file); the new file is stored;
// one transaction updates the row (the photo column too when `photo` is given: `replace` names the
// new file, `remove` sets NULL, absent keeps it); only after the commit is the old file deleted.
// If the transaction fails, the new file is deleted and the old one stays. `condition` is never
// written.
export async function savePatientProfile(
  db: LocalDb,
  files: PhotoFiles,
  input: PatientProfileInput,
  photo?: PhotoChange,
): Promise<PatientRecord> {
  let newName: string | null = null;
  try {
    const profile = normalizePatientProfileInput(input);
    assertPatientProfileDates(profile, localToday());
    if (photo?.kind === 'replace') newName = await files.storePhoto(photo.uri);
    const photoFile =
      photo === undefined
        ? undefined
        : photo.kind === 'replace'
          ? newName
          : null;
    let previous: string | null = null;
    try {
      previous = await db.transaction((tx) =>
        updateRow(tx, profile, photoFile),
      );
    } catch (error) {
      if (newName) await files.deletePhoto(newName);
      throw error;
    }
    if (photo && previous && previous !== newName) {
      await files.deletePhoto(previous);
    }
    // The read-back comes first: a failing read must not delete the file a retry would use.
    const saved = await readPatient(db);
    if (photo?.kind === 'replace') await files.discardCached(photo.uri);
    return saved;
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// First launch's "Create profile": the single `patient` row and nothing else (no ALSFRS-R entry,
// no sample data). The rules are shared's: the name trimmed and required, the care partner
// relation only with a care partner name, the diagnosis month only when not under evaluation, no
// date after the phone's today. A refusal is a BAD_USER_INPUT with shared's message; nothing is
// written then. `photoUri` is the picked, resized JPEG: it is stored first, and deleted again if
// the insert fails.
export async function createPatientProfile(
  db: LocalDb,
  files: PhotoFiles,
  input: PatientProfileInput,
  photoUri?: string | null,
): Promise<PatientRecord> {
  let photoFile: string | null = null;
  try {
    const profile = normalizePatientProfileInput(input);
    assertPatientProfileDates(profile, localToday());
    if (photoUri) photoFile = await files.storePhoto(photoUri);

    const id = newId();
    const now = nowIso();
    try {
      await db.transaction(async (tx) => {
        if (await tx.get('SELECT 1 AS present FROM patient')) {
          throw new LocalDataError(
            'BAD_USER_INPUT',
            'A care profile already exists on this phone.',
          );
        }
        await tx.run(
          `INSERT INTO patient (
             id, name, photo_file, date_of_birth, diagnosis_year_month, under_evaluation,
             physician_name, care_center_name, physician_phone,
             care_partner_name, care_partner_relation, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            profile.name,
            photoFile,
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
    } catch (error) {
      if (photoFile) await files.deletePhoto(photoFile);
      throw error;
    }
    const created = await readPatient(db);
    await files.discardCached(photoUri);
    return created;
  } catch (error) {
    throw toLocalDataError(error);
  }
}
