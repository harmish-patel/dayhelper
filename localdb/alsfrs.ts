// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  assertAssessmentDates,
  canRemoveFunctionalAssessment,
  functionalAssessmentTotal,
  normalizeFunctionalAssessmentInput,
  type FunctionalAssessmentInput,
} from '@alsli-lite/shared/dist/alsfrs/assessment';

import {
  appointmentsForDateIn,
  getPastAppointmentOccurrences,
  type AppointmentVisit,
  type PastVisit,
} from './appointments';
import { localToday, nowIso } from './clock';
import { LocalDataError, toLocalDataError } from './errors';
import { newId } from './ids';
import type { LocalDb } from './sqlite';

// The ALSFRS-R domain of the phone's database: one function per operation of the profile service
// (alsli-profile-service mutations.ts), with its rules from `@alsli-lite/shared` and its messages.
// `today` is always the phone's own date. Every failure leaves as a LocalDataError.

export const ASSESSMENT_TABLES = ['functional_assessments'] as const;

export const DUPLICATE_ASSESSMENT_MESSAGE =
  'An assessment for this patient and date already exists';
const NOT_FOUND_MESSAGE = 'Assessment not found';
const LAST_ENTRY_MESSAGE = 'The only entry cannot be removed.';

// One entry (GraphQL `FunctionalAssessment`); `total` is derived on read, never stored.
export type FunctionalAssessmentRecord = {
  id: string;
  assessmentDate: string;
  bulbar: number;
  fineMotor: number;
  grossMotor: number;
  respiratory: number;
  total: number;
  visitLabel: string;
  appointmentId: string | null;
  appointmentDate: string | null;
  notes: string | null;
  weightLbs: number | null;
  createdAt: string;
  updatedAt: string;
};

type AssessmentRow = {
  id: string;
  assessment_date: string;
  bulbar: number;
  fine_motor: number;
  gross_motor: number;
  respiratory: number;
  visit_label: string;
  appointment_id: string | null;
  appointment_date: string | null;
  notes: string | null;
  weight_lbs: number | null;
  created_at: string;
  updated_at: string;
};

function toRecord(row: AssessmentRow): FunctionalAssessmentRecord {
  const scores = {
    bulbar: row.bulbar,
    fineMotor: row.fine_motor,
    grossMotor: row.gross_motor,
    respiratory: row.respiratory,
  };
  return {
    id: row.id,
    assessmentDate: row.assessment_date,
    ...scores,
    total: functionalAssessmentTotal(scores),
    visitLabel: row.visit_label,
    appointmentId: row.appointment_id,
    appointmentDate: row.appointment_date,
    notes: row.notes,
    weightLbs: row.weight_lbs,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Every entry, oldest first (R-L31).
export async function getFunctionalAssessments(
  db: LocalDb,
): Promise<FunctionalAssessmentRecord[]> {
  try {
    const rows = await db.all<AssessmentRow>(
      'SELECT * FROM functional_assessments ORDER BY assessment_date ASC',
    );
    return rows.map(toRecord);
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The one chain create and update both run (the service's validateAssessmentInput): scores first,
// then every other field, then the dates against the phone's today.
function validate(input: FunctionalAssessmentInput) {
  functionalAssessmentTotal(input);
  const entry = normalizeFunctionalAssessmentInput(input);
  assertAssessmentDates(entry, localToday());
  return entry;
}

async function assertDateFree(
  tx: LocalDb,
  date: string,
  exceptId: string | null,
): Promise<void> {
  const taken = await tx.get<{ id: string }>(
    'SELECT id FROM functional_assessments WHERE assessment_date = ? AND id IS NOT ?',
    [date, exceptId],
  );
  if (taken) {
    throw new LocalDataError(
      'DUPLICATE_ASSESSMENT',
      DUPLICATE_ASSESSMENT_MESSAGE,
    );
  }
}

async function readRecord(
  tx: LocalDb,
  id: string,
): Promise<FunctionalAssessmentRecord> {
  const row = await tx.get<AssessmentRow>(
    'SELECT * FROM functional_assessments WHERE id = ?',
    [id],
  );
  if (!row) throw new LocalDataError('NOT_FOUND', NOT_FOUND_MESSAGE);
  return toRecord(row);
}

// Adds an entry. A second entry for a date is DUPLICATE_ASSESSMENT.
export async function createFunctionalAssessment(
  db: LocalDb,
  input: FunctionalAssessmentInput,
): Promise<FunctionalAssessmentRecord> {
  try {
    const entry = validate(input);
    return await db.transaction(async (tx) => {
      await assertDateFree(tx, entry.assessmentDate, null);
      const id = newId();
      const now = nowIso();
      await tx.run(
        `INSERT INTO functional_assessments
          (id, assessment_date, bulbar, fine_motor, gross_motor, respiratory, visit_label,
           appointment_id, appointment_date, notes, weight_lbs, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          entry.assessmentDate,
          entry.bulbar,
          entry.fineMotor,
          entry.grossMotor,
          entry.respiratory,
          entry.visitLabel,
          entry.appointmentId,
          entry.appointmentDate,
          entry.notes,
          entry.weightLbs,
          now,
          now,
        ],
      );
      return await readRecord(tx, id);
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Replaces every field of one entry; its creation time is kept (R-L29).
export async function updateFunctionalAssessment(
  db: LocalDb,
  id: string,
  input: FunctionalAssessmentInput,
): Promise<FunctionalAssessmentRecord> {
  try {
    const entry = validate(input);
    return await db.transaction(async (tx) => {
      await readRecord(tx, id);
      await assertDateFree(tx, entry.assessmentDate, id);
      await tx.run(
        `UPDATE functional_assessments
            SET assessment_date = ?, bulbar = ?, fine_motor = ?, gross_motor = ?,
                respiratory = ?, visit_label = ?, appointment_id = ?, appointment_date = ?,
                notes = ?, weight_lbs = ?, updated_at = ?
          WHERE id = ?`,
        [
          entry.assessmentDate,
          entry.bulbar,
          entry.fineMotor,
          entry.grossMotor,
          entry.respiratory,
          entry.visitLabel,
          entry.appointmentId,
          entry.appointmentDate,
          entry.notes,
          entry.weightLbs,
          nowIso(),
          id,
        ],
      );
      return await readRecord(tx, id);
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Removes one entry unless it is the only one (R-L30); the count is read inside the transaction
// (R-L33). An unknown id is false, before any count.
export async function deleteFunctionalAssessment(
  db: LocalDb,
  id: string,
): Promise<boolean> {
  try {
    return await db.transaction(async (tx) => {
      const exists = await tx.get<{ id: string }>(
        'SELECT id FROM functional_assessments WHERE id = ?',
        [id],
      );
      if (!exists) return false;
      const counted = await tx.get<{ n: number }>(
        'SELECT COUNT(*) AS n FROM functional_assessments',
      );
      if (!canRemoveFunctionalAssessment(counted?.n ?? 0)) {
        throw new LocalDataError('BAD_USER_INPUT', LAST_ENTRY_MESSAGE);
      }
      await tx.run('DELETE FROM functional_assessments WHERE id = ?', [id]);
      return true;
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The visits the "CLINIC VISIT" picker draws on (the AlsfrsVisits query): today's and the past
// ones, read in one transaction so both lists come from one snapshot. `today` is the caller's
// (the hook's), so its cache key and this read agree.
export async function getAlsfrsVisits(
  db: LocalDb,
  today: string = localToday(),
): Promise<{ todayVisits: AppointmentVisit[]; pastVisits: PastVisit[] }> {
  try {
    return await db.transaction(async (tx) => ({
      todayVisits: await appointmentsForDateIn(tx, today),
      pastVisits: await getPastAppointmentOccurrences(tx),
    }));
  } catch (error) {
    throw toLocalDataError(error);
  }
}
