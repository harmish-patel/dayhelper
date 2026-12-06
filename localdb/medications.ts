// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import {
  assertNotAfter,
  assertPlausibleToday,
} from '@alsli-lite/shared/dist/date/today';
import { normalizeMedicationNote } from '@alsli-lite/shared/dist/medication/dayNote';
import {
  isActiveOn,
  medicationsOnDate,
  orderMedications,
} from '@alsli-lite/shared/dist/medication/dayList';
import {
  assertMedicationLabels,
  planMedicationSave,
  type MedicationSaveInput,
  type MedicationSavePlan,
} from '@alsli-lite/shared/dist/medication/planSave';
import { assertRemovable } from '@alsli-lite/shared/dist/medication/removable';
import { isDoseLogged } from '@alsli-lite/shared/dist/occurrence/logged';
import { rangeToGenerate } from '@alsli-lite/shared/dist/occurrence/generation';
import {
  planMedicationEnd,
  type ExistingDose,
} from '@alsli-lite/shared/dist/occurrence/occurrencePlan';
import { summarizeDosePlan } from '@alsli-lite/shared/dist/occurrence/planSummary';
import { planDoseTopUp } from '@alsli-lite/shared/dist/occurrence/topUp';

import type {
  DoseChange,
  MedicationCategory,
  MedicationInput,
} from '../gql/graphql';
import { currentDate, localToday, nowIso } from './clock';
import { LocalDataError, toLocalDataError } from './errors';
import { isUuid, newId } from './ids';
import type { LocalDb, SqlParam } from './sqlite';

// The medications domain of the phone's database: one function per operation of the medications
// service (queries.ts, mutations.ts), with the service's rules from `@alsli-lite/shared` and the
// service's messages. Records carry the GraphQL field names and enum spellings the screens
// already use; SQLite stores the enums in lowercase. `today` is always the phone's own date
// (`localToday()`, never input) and `now` for shared's plausibility check is `currentDate()`, so
// a test that fixes the clock fixes both. Every failure leaves as a LocalDataError.

// The tables a write of medications changes (store.ts re-runs the readers of these).
export const MEDICATION_TABLES = [
  'medications',
  'medication_schedule_times',
  'medication_doses',
  'medication_day_notes',
] as const;

// A medication as the Medications tab and the sheet read it (GraphQL `Medication`).
export type Medication = {
  id: string;
  name: string;
  category: MedicationCategory;
  dosage: string;
  frequencyLabel: string;
  scheduleTimes: string[];
  startDate: string;
  endDate: string | null;
  instructions: string | null;
  refillDate: string | null;
  prescriber: string | null;
  // Any dose of it, on any date, is ticked (shared's isDoseLogged): the sheet offers Discontinue
  // instead of Remove (stopAction).
  hasLoggedDose: boolean;
};

// One stored dose (GraphQL `MedicationDose`).
export type MedicationDose = {
  id: string;
  medicationId: string;
  date: string;
  timeOfDay: string;
  dosage: string;
  instructions: string | null;
  taken: boolean;
  takenAt: string | null;
};

// One medication on one day (GraphQL `MedicationForDate`); `id` is "<medicationId>:<date>".
export type MedicationForDate = {
  id: string;
  date: string;
  medication: Medication;
  doses: MedicationDose[];
  note: string | null;
};

// What saving a medication would change (GraphQL `MedicationChangePreview`).
export type MedicationChangePreview = {
  firstChangedDate: string | null;
  backfillFrom: string | null;
  today: {
    timeOfDay: string;
    dosage: string;
    taken: boolean;
    change: DoseChange;
  }[];
};

type MedicationRow = {
  id: string;
  name: string;
  dosage: string;
  frequency_label: string;
  category: string;
  instructions: string | null;
  refill_date: string | null;
  prescriber: string | null;
  start_date: string;
  end_date: string | null;
  generated_through: string;
  created_at: string;
  updated_at: string;
};

type DoseRow = {
  id: string;
  medication_id: string;
  date: string;
  time_of_day: string;
  dosage: string;
  instructions: string | null;
  taken_at: string | null;
};

const MEDICATION_NOT_FOUND = 'Medication not found';
const DOSE_NOT_FOUND = 'Dose not found';

function notFound(message: string): LocalDataError {
  return new LocalDataError('NOT_FOUND', message);
}

function toMedication(
  row: MedicationRow,
  times: string[],
  hasLoggedDose: boolean,
): Medication {
  return {
    id: row.id,
    name: row.name,
    category: row.category.toUpperCase() as MedicationCategory,
    dosage: row.dosage,
    frequencyLabel: row.frequency_label,
    scheduleTimes: times,
    startDate: row.start_date,
    endDate: row.end_date,
    instructions: row.instructions,
    refillDate: row.refill_date,
    prescriber: row.prescriber,
    hasLoggedDose,
  };
}

function toDose(row: DoseRow): MedicationDose {
  return {
    id: row.id,
    medicationId: row.medication_id,
    date: row.date,
    timeOfDay: row.time_of_day,
    dosage: row.dosage,
    instructions: row.instructions,
    // What counts as taken is a ticked time (shared's isDoseLogged says the same).
    taken: row.taken_at !== null,
    takenAt: row.taken_at,
  };
}

function toExistingDose(row: DoseRow): ExistingDose {
  return {
    id: row.id,
    date: row.date,
    timeOfDay: row.time_of_day,
    dosage: row.dosage,
    instructions: row.instructions,
    takenAt: row.taken_at,
  };
}

async function scheduleTimesOf(
  db: LocalDb,
  medicationId: string,
): Promise<string[]> {
  const rows = await db.all<{ time_of_day: string }>(
    'SELECT time_of_day FROM medication_schedule_times WHERE medication_id = ? ORDER BY time_of_day',
    [medicationId],
  );
  return rows.map((row) => row.time_of_day);
}

// The ids of the medications with a ticked dose on any date. The SQL only narrows to rows that
// can be logged; shared's isDoseLogged decides.
async function medicationsWithLoggedDose(db: LocalDb): Promise<Set<string>> {
  const rows = await db.all<{ medication_id: string; taken_at: string }>(
    'SELECT medication_id, taken_at FROM medication_doses WHERE taken_at IS NOT NULL',
  );
  return new Set(
    rows
      .filter((row) => isDoseLogged({ takenAt: row.taken_at }))
      .map((row) => row.medication_id),
  );
}

async function readMedication(db: LocalDb, id: string): Promise<Medication> {
  const row = await db.get<MedicationRow>(
    'SELECT * FROM medications WHERE id = ?',
    [id],
  );
  if (!row) throw notFound(MEDICATION_NOT_FOUND);
  return toMedication(
    row,
    await scheduleTimesOf(db, id),
    (await medicationsWithLoggedDose(db)).has(id),
  );
}

// A medication row as shared's rules read it: createdAt as ISO text, the row kept to hand back.
function orderable(row: MedicationRow) {
  return {
    id: row.id,
    startDate: row.start_date,
    createdAt: row.created_at,
    row,
  };
}

// Top-up on read: makes sure every medication has dose rows through `through` (the service's
// topUpDoses). Shared's planDoseTopUp says which rows each is missing from its current regimen;
// they are inserted with the slot as the guard, and `generated_through` records how far it got.
// Runs inside the caller's transaction. It is not a write that refreshes readers: every reader
// would make the same rows.
async function topUpDoses(tx: LocalDb, through: string): Promise<void> {
  const today = localToday();
  const behind = await tx.all<MedicationRow>(
    'SELECT * FROM medications WHERE generated_through < ? ORDER BY id',
    [through],
  );
  for (const medication of behind) {
    if (
      !rangeToGenerate(
        medication.generated_through,
        through,
        medication.end_date,
        today,
      )
    ) {
      continue;
    }
    const plan = planDoseTopUp({
      medication: {
        startDate: medication.start_date,
        endDate: medication.end_date,
        times: await scheduleTimesOf(tx, medication.id),
        dosage: medication.dosage,
        instructions: medication.instructions,
        generatedThrough: medication.generated_through,
      },
      through,
      today,
    });
    if (!plan) continue;
    await insertDoses(tx, medication.id, plan.rows, true);
    await tx.run('UPDATE medications SET generated_through = ? WHERE id = ?', [
      plan.generatedThrough,
      medication.id,
    ]);
  }
}

// Rows per INSERT: eight columns each, well under SQLite's variable limit.
const INSERT_CHUNK = 50;

async function insertDoses(
  tx: LocalDb,
  medicationId: string,
  doses: {
    date: string;
    timeOfDay: string;
    dosage: string;
    instructions: string | null;
  }[],
  ignoreExisting: boolean,
): Promise<void> {
  const now = nowIso();
  for (let i = 0; i < doses.length; i += INSERT_CHUNK) {
    const chunk = doses.slice(i, i + INSERT_CHUNK);
    const params: SqlParam[] = [];
    for (const dose of chunk) {
      params.push(
        newId(),
        medicationId,
        dose.date,
        dose.timeOfDay,
        dose.dosage,
        dose.instructions,
        now,
        now,
      );
    }
    await tx.run(
      `INSERT INTO medication_doses
         (id, medication_id, date, time_of_day, dosage, instructions, created_at, updated_at)
       VALUES ${chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}
       ${ignoreExisting ? 'ON CONFLICT (medication_id, date, time_of_day) DO NOTHING' : ''}`,
      params,
    );
  }
}

async function deleteDoses(tx: LocalDb, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += INSERT_CHUNK) {
    const chunk = ids.slice(i, i + INSERT_CHUNK);
    await tx.run(
      `DELETE FROM medication_doses WHERE id IN (${chunk.map(() => '?').join(', ')})`,
      chunk,
    );
  }
}

async function replaceScheduleTimes(
  tx: LocalDb,
  medicationId: string,
  times: string[],
): Promise<void> {
  await tx.run(
    'DELETE FROM medication_schedule_times WHERE medication_id = ?',
    [medicationId],
  );
  for (const time of times) {
    await tx.run(
      'INSERT INTO medication_schedule_times (medication_id, time_of_day) VALUES (?, ?)',
      [medicationId, time],
    );
  }
}

// The stored medication and its dose rows dated today or later, the two inputs of the edit
// planner. First tops up through today, so a medication nobody read for some days has no
// ungenerated gap before the plan starts from today. An unknown or malformed id is NOT_FOUND.
async function loadForEdit(
  tx: LocalDb,
  id: string,
  today: string,
): Promise<{ stored: MedicationRow; rows: DoseRow[] }> {
  if (!isUuid(id)) throw notFound(MEDICATION_NOT_FOUND);
  await topUpDoses(tx, today);
  const stored = await tx.get<MedicationRow>(
    'SELECT * FROM medications WHERE id = ?',
    [id],
  );
  if (!stored) throw notFound(MEDICATION_NOT_FOUND);
  const rows = await tx.all<DoseRow>(
    'SELECT * FROM medication_doses WHERE medication_id = ? AND date >= ? ORDER BY date, time_of_day',
    [id, today],
  );
  return { stored, rows };
}

// The one rule the save and the dry run both call (R37), so the sheet's line and the stored
// doses cannot disagree.
function planSave(
  today: string,
  input: MedicationInput,
  stored: { medication: MedicationRow; rows: DoseRow[] } | null,
): MedicationSavePlan {
  return planMedicationSave({
    input: input as MedicationSaveInput,
    today,
    now: currentDate(),
    stored: stored && {
      medication: {
        startDate: stored.medication.start_date,
        endDate: stored.medication.end_date,
        generatedThrough: stored.medication.generated_through,
      },
      rows: stored.rows.map(toExistingDose),
    },
  });
}

// The prescriptions, started earliest first (shared's order). With `activeOn`, only those not
// ended before that date; one that starts later is still listed (R-L21 to R-L23).
export async function getMedications(
  db: LocalDb,
  activeOn?: string | null,
): Promise<Medication[]> {
  try {
    // An impossible date is refused even when there is nothing to filter.
    if (activeOn != null) isActiveOn(null, activeOn);
    const rows = await db.all<MedicationRow>('SELECT * FROM medications');
    const listed = orderMedications(rows.map(orderable)).filter(
      (m) => activeOn == null || isActiveOn(m.row.end_date, activeOn),
    );
    const logged = await medicationsWithLoggedDose(db);
    const medications: Medication[] = [];
    for (const { row } of listed) {
      medications.push(
        toMedication(
          row,
          await scheduleTimesOf(db, row.id),
          logged.has(row.id),
        ),
      );
    }
    return medications;
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The medications with at least one dose row on `date`, each with that day's doses by time and
// that day's note, inside the caller's open transaction: tops up, then reads. For a caller that
// reads several domains in one transaction (the Journal's day view); transactions do not nest.
export async function medicationsForDateIn(
  tx: LocalDb,
  date: string,
): Promise<MedicationForDate[]> {
  // A well-formed but impossible date (2026-02-30) is refused here; SQLite would not.
  addDays(date, 0);
  await topUpDoses(tx, date);
  return readMedicationsForDate(tx, date);
}

// The medications with at least one dose row on `date`, each with that day's doses by time and
// that day's note. Tops up first, in the same transaction as the read.
export async function getMedicationsForDate(
  db: LocalDb,
  date: string,
): Promise<MedicationForDate[]> {
  try {
    return await db.transaction((tx) => medicationsForDateIn(tx, date));
  } catch (error) {
    throw toLocalDataError(error);
  }
}

async function readMedicationsForDate(
  tx: LocalDb,
  date: string,
): Promise<MedicationForDate[]> {
  const medications = await tx.all<MedicationRow>('SELECT * FROM medications');
  const doses = await tx.all<DoseRow>(
    'SELECT * FROM medication_doses WHERE date = ? ORDER BY time_of_day',
    [date],
  );
  const notes = await tx.all<{ medication_id: string; note: string }>(
    'SELECT medication_id, note FROM medication_day_notes WHERE date = ?',
    [date],
  );
  const listed = medicationsOnDate(
    medications.map(orderable),
    doses.map((row) => ({
      medicationId: row.medication_id,
      date: row.date,
      timeOfDay: row.time_of_day,
      row,
    })),
    notes.map((n) => ({ medicationId: n.medication_id, date, note: n.note })),
    date,
  );
  const logged = await medicationsWithLoggedDose(tx);
  const result: MedicationForDate[] = [];
  for (const entry of listed) {
    result.push({
      id: `${entry.id}:${date}`,
      date,
      medication: toMedication(
        entry.row,
        await scheduleTimesOf(tx, entry.id),
        logged.has(entry.id),
      ),
      doses: entry.doses.map((d) => toDose(d.row)),
      note: entry.note,
    });
  }
  return result;
}

// Thrown to roll a dry run back; carries what it found.
class DryRun<T> {
  constructor(readonly value: T) {}
}

// What saving `input` would change, from the same planner as the save, writing nothing (the top-up
// an edit needs is rolled back with the rest). `id` null is the dry run of an add.
export async function previewMedicationChange(
  db: LocalDb,
  id: string | null,
  input: MedicationInput,
): Promise<MedicationChangePreview> {
  const today = localToday();
  try {
    let plan: MedicationSavePlan;
    if (id === null) {
      plan = planSave(today, input, null);
    } else {
      // Before any database access, so a refusal reads nothing.
      assertPlausibleToday(today, currentDate());
      assertMedicationLabels(input as MedicationSaveInput);
      try {
        await db.transaction(async (tx) => {
          const { stored, rows } = await loadForEdit(tx, id, today);
          throw new DryRun(
            planSave(today, input, { medication: stored, rows }),
          );
        });
        throw new Error('unreachable');
      } catch (caught) {
        if (!(caught instanceof DryRun)) throw caught;
        plan = (caught as DryRun<MedicationSavePlan>).value;
      }
    }
    const summary = summarizeDosePlan(plan.plan);
    return {
      firstChangedDate: summary.firstChangedDate,
      backfillFrom: summary.backfillFrom,
      today: summary.today.map((dose) => ({
        timeOfDay: dose.timeOfDay,
        dosage: dose.dosage,
        taken: dose.taken,
        change: dose.change.toUpperCase() as DoseChange,
      })),
    };
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Adds a prescription starting on `input.startDate` (today, later, or in the past) with its dose
// rows, in one transaction. Every refusal of the shared planner is a BAD_USER_INPUT and writes
// nothing.
export async function createMedication(
  db: LocalDb,
  input: MedicationInput,
): Promise<Medication> {
  const today = localToday();
  try {
    // Before any database access, so a refused add reads and writes nothing.
    const { template, plan } = planSave(today, input, null);
    const id = newId();
    // The read-back is inside the transaction: if it fails nothing is committed, so a retry cannot
    // store the medication twice (a committed save must never surface as an error).
    return await db.transaction(async (tx) => {
      const now = nowIso();
      await tx.run(
        `INSERT INTO medications
           (id, name, dosage, frequency_label, category, instructions, refill_date, prescriber,
            start_date, end_date, generated_through, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
        [
          id,
          template.name,
          template.dosage,
          template.frequencyLabel,
          template.category.toLowerCase(),
          template.instructions,
          template.refillDate,
          template.prescriber,
          plan.startDate,
          plan.generatedThrough,
          now,
          now,
        ],
      );
      await replaceScheduleTimes(tx, id, template.scheduleTimes);
      await insertDoses(tx, id, plan.insert, false);
      return await readMedication(tx, id);
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Saves a full snapshot of the medication in one transaction: the labels, the regimen and the
// times, and the dose rows from today on by the edit rule (taken doses stay, today is capped on
// the edit day, past rows are never touched).
export async function updateMedication(
  db: LocalDb,
  id: string,
  input: MedicationInput,
): Promise<Medication> {
  const today = localToday();
  try {
    // Before any database access, so a refusal reads and writes nothing (an unknown id with a
    // blank name is BAD_USER_INPUT, not NOT_FOUND).
    assertPlausibleToday(today, currentDate());
    assertMedicationLabels(input as MedicationSaveInput);
    return await db.transaction(async (tx) => {
      const { stored, rows } = await loadForEdit(tx, id, today);
      const { template, plan } = planSave(today, input, {
        medication: stored,
        rows,
      });
      await tx.run(
        `UPDATE medications
            SET name = ?, category = ?, prescriber = ?, refill_date = ?, frequency_label = ?,
                dosage = ?, instructions = ?, start_date = ?, generated_through = ?, updated_at = ?
          WHERE id = ?`,
        [
          template.name,
          template.category.toLowerCase(),
          template.prescriber,
          template.refillDate,
          template.frequencyLabel,
          template.dosage,
          template.instructions,
          plan.startDate,
          plan.generatedThrough,
          nowIso(),
          id,
        ],
      );
      await replaceScheduleTimes(tx, id, template.scheduleTimes);
      await deleteDoses(
        tx,
        plan.delete.map((dose) => dose.id),
      );
      await insertDoses(tx, id, plan.insert, false);
      return await readMedication(tx, id);
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Discontinue: ends the medication yesterday and deletes today's and later untaken doses; a dose
// ticked today stays, past rows are never touched. A medication with no history is refused (it is
// removed instead).
export async function endMedication(
  db: LocalDb,
  id: string,
): Promise<{ id: string; endDate: string }> {
  const today = localToday();
  try {
    assertPlausibleToday(today, currentDate());
    return await db.transaction(async (tx) => {
      const { stored, rows } = await loadForEdit(tx, id, today);
      const plan = planMedicationEnd({
        today,
        stored: {
          startDate: stored.start_date,
          endDate: stored.end_date,
          generatedThrough: stored.generated_through,
        },
        rows: rows.map(toExistingDose),
      });
      await deleteDoses(
        tx,
        plan.delete.map((dose) => dose.id),
      );
      await tx.run(
        'UPDATE medications SET end_date = ?, updated_at = ? WHERE id = ?',
        [plan.endDate, nowIso(), id],
      );
      return { id, endDate: plan.endDate };
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Removes a medication, its times and every dose row, but only when it has no past days. False
// for an unknown or malformed id.
export async function deleteMedication(
  db: LocalDb,
  id: string,
): Promise<boolean> {
  const today = localToday();
  try {
    assertPlausibleToday(today, currentDate());
    // A malformed id is, to the caller, just an unknown medication.
    if (!isUuid(id)) return false;
    return await db.transaction(async (tx) => {
      const row = await tx.get<{ start_date: string }>(
        'SELECT start_date FROM medications WHERE id = ?',
        [id],
      );
      if (!row) return false;
      // Every dose row of it goes to shared's rule, which decides what counts as logged (#109).
      const doses = await tx.all<{ taken_at: string | null }>(
        'SELECT taken_at FROM medication_doses WHERE medication_id = ?',
        [id],
      );
      assertRemovable(
        row.start_date,
        today,
        doses.map((dose) => ({ takenAt: dose.taken_at })),
        currentDate(),
      );
      // The foreign keys cascade to the times, the doses and the day notes.
      await tx.run('DELETE FROM medications WHERE id = ?', [id]);
      return true;
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Ticks or unticks one stored dose, today or a past day, any number of times; a dose dated after
// today is refused. Writes only `taken_at` and `updated_at`.
export async function setDoseTaken(
  db: LocalDb,
  doseId: string,
  taken: boolean,
): Promise<MedicationDose> {
  const today = localToday();
  try {
    assertPlausibleToday(today, currentDate());
    if (!isUuid(doseId)) throw notFound(DOSE_NOT_FOUND);
    const dose = await db.get<DoseRow>(
      'SELECT * FROM medication_doses WHERE id = ?',
      [doseId],
    );
    if (!dose) throw notFound(DOSE_NOT_FOUND);
    assertNotAfter(dose.date, today);
    const now = nowIso();
    await db.run(
      'UPDATE medication_doses SET taken_at = ?, updated_at = ? WHERE id = ?',
      [taken ? now : null, now, doseId],
    );
    const updated = await db.get<DoseRow>(
      'SELECT * FROM medication_doses WHERE id = ?',
      [doseId],
    );
    if (!updated) throw notFound(DOSE_NOT_FOUND);
    return toDose(updated);
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Sets, replaces or clears (blank or null) the note of one medication on one day. Writes only the
// note row: doses and taken flags are never touched (R-L16). The day must not be after today, and
// the medication must have doses that day.
export async function setMedicationNote(
  db: LocalDb,
  medicationId: string,
  date: string,
  note: string | null,
): Promise<{ id: string; note: string | null }> {
  const today = localToday();
  try {
    // Before any database access, so a refused note reads and writes nothing.
    assertPlausibleToday(today, currentDate());
    addDays(date, 0);
    assertNotAfter(date, today);
    const text = normalizeMedicationNote(note);
    if (!isUuid(medicationId)) throw notFound(MEDICATION_NOT_FOUND);
    return await db.transaction(async (tx) => {
      // Rows for `date` exist before the check below asks for them.
      await topUpDoses(tx, date);
      const applies = await tx.get(
        'SELECT 1 AS present FROM medication_doses WHERE medication_id = ? AND date = ? LIMIT 1',
        [medicationId, date],
      );
      if (!applies) throw notFound(MEDICATION_NOT_FOUND);
      if (text === null) {
        await tx.run(
          'DELETE FROM medication_day_notes WHERE medication_id = ? AND date = ?',
          [medicationId, date],
        );
      } else {
        const now = nowIso();
        await tx.run(
          `INSERT INTO medication_day_notes (medication_id, date, note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (medication_id, date)
           DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`,
          [medicationId, date, text, now, now],
        );
      }
      return { id: `${medicationId}:${date}`, note: text };
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}
