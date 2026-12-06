// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import { assertReadRange } from '@alsli-lite/shared/dist/date/limits';
import {
  assertNotAfter,
  assertPlausibleToday,
} from '@alsli-lite/shared/dist/date/today';
import { isActiveOn } from '@alsli-lite/shared/dist/medication/dayList';
import { assertCareRoutineRemovable } from '@alsli-lite/shared/dist/occurrence/careRoutineRemovable';
import { isSessionLogged } from '@alsli-lite/shared/dist/occurrence/logged';
import {
  planCareRoutineEnd,
  type ExistingSession,
  type NewSession,
  type SessionEditPlan,
} from '@alsli-lite/shared/dist/occurrence/occurrencePlan';
import {
  planCareRoutineSave,
  routineRuleOf,
  type CareRoutineSaveInput,
} from '@alsli-lite/shared/dist/occurrence/planSave';
import { summarizeOccurrencePlan } from '@alsli-lite/shared/dist/occurrence/planSummary';
import { maskToWeekdays } from '@alsli-lite/shared/dist/occurrence/recurrence';
import { normalizeSessionNote } from '@alsli-lite/shared/dist/occurrence/sessionNote';
import { planCareRoutineTopUp } from '@alsli-lite/shared/dist/occurrence/topUp';
import { orderCareRoutines } from '@alsli-lite/shared/dist/occurrence/visitOrder';

import type {
  CareRoutineCategory,
  CareRoutineInput,
  OccurrenceChange,
  RepeatFrequency,
  Weekday,
} from '../gql/graphql';
import { WEEKDAYS } from './appointments';
import { currentDate, localToday, nowIso } from './clock';
import { LocalDataError, toLocalDataError } from './errors';
import { isUuid, newId } from './ids';
import type { LocalDb, SqlParam } from './sqlite';

// The care routines domain of the phone's database: one function per operation of the appointments
// service's care routine files (careRoutineQueries.ts, careRoutineEdit.ts, careRoutineMutations.ts,
// careRoutineSave.ts, careRoutines.ts), with the service's rules from `@alsli-lite/shared` and the
// service's messages. Records carry the GraphQL field names and enum spellings the screens already
// use; SQLite stores the enums in lowercase and the weekdays as a bit mask. `today` is the phone's own
// date (`localToday()`, or the caller's fixed one, which the hooks check as plausible) and `now` for shared's rules is `currentDate()`,
// so a test that fixes the clock fixes both. Every failure leaves as a LocalDataError.

// The tables a write of care routines changes (store.ts re-runs the readers of these).
export const CARE_ROUTINE_TABLES = [
  'care_routines',
  'care_routine_occurrences',
] as const;

// The template as the screens read it (GraphQL `CareRoutine`).
export type CareRoutine = {
  id: string;
  title: string;
  category: CareRoutineCategory;
  startDate: string;
  endDate: string | null;
  scheduleFrom: string;
  timeOfDay: string;
  durationMinutes: number | null;
  instructions: string | null;
  // Any session of it, on any date, is logged (shared's isSessionLogged): the sheet offers End
  // instead of Remove (stopAction).
  hasLoggedSession: boolean;
  repeat: {
    frequency: RepeatFrequency;
    interval: number;
    weekdays: Weekday[];
    endsOn: null;
    occurrenceCount: null;
  };
};

// One routine on one day (GraphQL `CareRoutineOccurrence`), as the session applied that day.
export type CareRoutineSession = {
  id: string;
  date: string;
  timeOfDay: string;
  durationMinutes: number | null;
  instructions: string | null;
  done: boolean;
  note: string | null;
  routine: CareRoutine;
};

// The banner's "<logged>/<scheduled> logged today" (GraphQL `CareRoutineDaySummary`).
export type CareRoutineDaySummary = {
  date: string;
  scheduled: number;
  logged: number;
};

// What saving a routine would change (GraphQL `CareRoutineChangePreview`).
export type CareRoutineChangePreview = {
  firstChangedDate: string | null;
  backfillFrom: string | null;
  nextOccurrence: string | null;
  today: {
    date: string;
    timeOfDay: string;
    logged: boolean;
    change: OccurrenceChange;
  } | null;
};

type RoutineRow = {
  id: string;
  title: string;
  category: string;
  start_date: string;
  end_date: string | null;
  schedule_from: string;
  time_of_day: string;
  duration_minutes: number | null;
  instructions: string | null;
  repeat_frequency: string;
  repeat_interval: number;
  repeat_weekdays: number | null;
  generated_through: string;
  created_at: string;
  updated_at: string;
};

type SessionRow = {
  id: string;
  routine_id: string;
  date: string;
  time_of_day: string;
  duration_minutes: number | null;
  instructions: string | null;
  done: number;
  note: string | null;
};

const ROUTINE_NOT_FOUND = 'Care routine not found';
const SESSION_NOT_FOUND = 'Care routine session not found';

function notFound(message: string): LocalDataError {
  return new LocalDataError('NOT_FOUND', message);
}

function toCareRoutine(
  row: RoutineRow,
  hasLoggedSession: boolean,
): CareRoutine {
  return {
    id: row.id,
    title: row.title,
    category: row.category.toUpperCase() as CareRoutineCategory,
    startDate: row.start_date,
    endDate: row.end_date,
    scheduleFrom: row.schedule_from,
    timeOfDay: row.time_of_day,
    durationMinutes: row.duration_minutes,
    instructions: row.instructions,
    hasLoggedSession,
    repeat: {
      frequency: row.repeat_frequency.toUpperCase() as RepeatFrequency,
      interval: row.repeat_interval,
      weekdays: maskToWeekdays(row.repeat_weekdays).map(
        (day) => WEEKDAYS[day]!,
      ),
      endsOn: null,
      occurrenceCount: null,
    },
  };
}

// The ids of the routines with a logged session on any date. The SQL only narrows to rows that
// can be logged; shared's isSessionLogged decides.
async function routinesWithLoggedSession(db: LocalDb): Promise<Set<string>> {
  const rows = await db.all<{
    routine_id: string;
    done: number;
    note: string | null;
  }>(
    'SELECT routine_id, done, note FROM care_routine_occurrences WHERE done = 1 OR note IS NOT NULL',
  );
  return new Set(
    rows
      .filter((row) =>
        isSessionLogged({ done: row.done === 1, note: row.note }),
      )
      .map((row) => row.routine_id),
  );
}

function toSession(
  session: SessionRow,
  routine: RoutineRow,
  routineLogged: boolean,
): CareRoutineSession {
  return {
    id: session.id,
    date: session.date,
    timeOfDay: session.time_of_day,
    durationMinutes: session.duration_minutes,
    instructions: session.instructions,
    done: session.done === 1,
    note: session.note,
    routine: toCareRoutine(routine, routineLogged),
  };
}

function toExistingSession(row: SessionRow): ExistingSession {
  return {
    id: row.id,
    date: row.date,
    timeOfDay: row.time_of_day,
    durationMinutes: row.duration_minutes,
    instructions: row.instructions,
    done: row.done === 1,
    note: row.note,
  };
}

// The sheet's input as shared's planner takes it: the stored spellings (lowercase enums, weekdays
// as numbers), as the service's GraphQL enum mapping gives it.
function toSaveInput(
  input: CareRoutineInput,
): CareRoutineSaveInput & { category: string } {
  return {
    title: input.title,
    category: input.category.toLowerCase(),
    scheduleFrom: input.scheduleFrom,
    timeOfDay: input.timeOfDay,
    durationMinutes: input.durationMinutes ?? null,
    instructions: input.instructions ?? null,
    repeat: {
      frequency: input.repeat.frequency.toLowerCase() as
        'daily' | 'weekly' | 'monthly' | 'yearly',
      interval: input.repeat.interval,
      weekdays: input.repeat.weekdays?.map((day) => WEEKDAYS.indexOf(day)),
      endsOn: input.repeat.endsOn ?? null,
      occurrenceCount: input.repeat.occurrenceCount ?? null,
    },
  };
}

// Rows per INSERT: eight columns each (400 variables), well under SQLite's variable limit.
const INSERT_CHUNK = 50;

// Inserts session rows with the slot as the guard: a day that already has a row keeps it.
async function insertSessions(
  tx: LocalDb,
  routineId: string,
  sessions: NewSession[],
): Promise<void> {
  const now = nowIso();
  for (let i = 0; i < sessions.length; i += INSERT_CHUNK) {
    const chunk = sessions.slice(i, i + INSERT_CHUNK);
    const params: SqlParam[] = [];
    for (const session of chunk) {
      params.push(
        newId(),
        routineId,
        session.date,
        session.timeOfDay,
        session.durationMinutes,
        session.instructions,
        now,
        now,
      );
    }
    await tx.run(
      `INSERT INTO care_routine_occurrences
         (id, routine_id, date, time_of_day, duration_minutes, instructions, created_at, updated_at)
       VALUES ${chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}
       ON CONFLICT (routine_id, date) DO NOTHING`,
      params,
    );
  }
}

async function deleteSessions(tx: LocalDb, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += INSERT_CHUNK) {
    const chunk = ids.slice(i, i + INSERT_CHUNK);
    await tx.run(
      `DELETE FROM care_routine_occurrences WHERE id IN (${chunk.map(() => '?').join(', ')})`,
      chunk,
    );
  }
}

// Top-up on read (the service's topUpSessions): makes sure each routine that can still gain rows
// has session rows through `date`. Shared's planCareRoutineTopUp says which rows are missing and
// how far they reach (it stops at the routine's end date and the read limit); they are inserted
// with the slot as the guard and `generated_through` records how far it got. Runs inside the
// caller's transaction. It is not a write that refreshes readers: every reader would make the
// same rows.
async function topUpSessions(
  tx: LocalDb,
  date: string,
  today: string,
): Promise<void> {
  const behind = await tx.all<RoutineRow>(
    `SELECT * FROM care_routines
      WHERE generated_through < ? AND (end_date IS NULL OR end_date > generated_through)
      ORDER BY id`,
    [date],
  );
  for (const routine of behind) {
    const plan = planCareRoutineTopUp({
      routine: {
        scheduleFrom: routine.schedule_from,
        endDate: routine.end_date,
        rule: routineRuleOf({
          frequency: routine.repeat_frequency as 'daily' | 'weekly' | 'monthly',
          interval: routine.repeat_interval,
          weekdays: routine.repeat_weekdays,
        }),
        timeOfDay: routine.time_of_day,
        durationMinutes: routine.duration_minutes,
        instructions: routine.instructions,
        generatedThrough: routine.generated_through,
      },
      through: date,
      today,
    });
    if (!plan) continue;
    await insertSessions(tx, routine.id, plan.rows);
    await tx.run(
      'UPDATE care_routines SET generated_through = ? WHERE id = ?',
      [plan.generatedThrough, routine.id],
    );
  }
}

// The routines, in shared's order (time of day, then title A to Z; the SQL order only starts the
// ties). With `activeOn`, only those not ended before that date; one that starts later is still
// listed (R-L22, R-L23). Reads the templates only: no top-up.
export async function getCareRoutines(
  db: LocalDb,
  activeOn?: string | null,
): Promise<CareRoutine[]> {
  try {
    // An impossible date is refused even when there is nothing to filter.
    if (activeOn != null) isActiveOn(null, activeOn);
    const rows = await db.all<RoutineRow>(
      'SELECT * FROM care_routines ORDER BY created_at, id',
    );
    const logged = await routinesWithLoggedSession(db);
    return orderCareRoutines(
      rows
        .filter((row) => activeOn == null || isActiveOn(row.end_date, activeOn))
        .map((row) => ({
          row,
          title: row.title,
          timeOfDay: row.time_of_day,
        })),
    ).map(({ row }) => toCareRoutine(row, logged.has(row.id)));
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// A day's sessions with their templates, ordered by shared, inside the caller's open transaction:
// tops up first, then reads. A session whose routine is gone is left out. For a caller that reads
// several domains in one transaction (the Journal's day view); transactions do not nest.
export async function careRoutinesForDateIn(
  tx: LocalDb,
  date: string,
): Promise<CareRoutineSession[]> {
  // A well-formed but impossible date (2026-02-30) is refused here; SQLite would not.
  addDays(date, 0);
  await topUpSessions(tx, date, localToday());
  const sessions = await tx.all<SessionRow>(
    `SELECT * FROM care_routine_occurrences WHERE date = ? ORDER BY created_at, id`,
    [date],
  );
  return sessionsWithRoutines(tx, sessions);
}

// Each session with its template, ordered by shared (time of day, then title). A session whose
// routine is gone is left out.
async function sessionsWithRoutines(
  tx: LocalDb,
  sessions: SessionRow[],
): Promise<CareRoutineSession[]> {
  const wanted = [...new Set(sessions.map((session) => session.routine_id))];
  const routines: RoutineRow[] = [];
  for (let i = 0; i < wanted.length; i += INSERT_CHUNK) {
    const chunk = wanted.slice(i, i + INSERT_CHUNK);
    routines.push(
      ...(await tx.all<RoutineRow>(
        `SELECT * FROM care_routines WHERE id IN (${chunk.map(() => '?').join(', ')})`,
        chunk,
      )),
    );
  }
  const byId = new Map(routines.map((routine) => [routine.id, routine]));
  const pairs = sessions.flatMap((session) => {
    const routine = byId.get(session.routine_id);
    return routine
      ? [
          {
            session,
            routine,
            title: routine.title,
            timeOfDay: session.time_of_day,
          },
        ]
      : [];
  });
  const logged = await routinesWithLoggedSession(tx);
  return orderCareRoutines(pairs).map(({ session, routine }) =>
    toSession(session, routine, logged.has(routine.id)),
  );
}

// A day's sessions, by time of day then title. A routine is "scheduled today" when it has a row
// here.
export async function getCareRoutinesForDate(
  db: LocalDb,
  date: string,
): Promise<CareRoutineSession[]> {
  try {
    return await db.transaction((tx) => careRoutinesForDateIn(tx, date));
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The dates (with ids) of the sessions dated in `from`..`to`, inclusive, for the Journal's week
// strip: the service's careRoutineOccurrencesInRange. Tops up through `to` first, in the same
// transaction (the connected app does, so a repeating routine shows its dot the same way). At most
// 366 days. Like any top-up it writes no refresh.
export async function getCareRoutineOccurrencesInRange(
  db: LocalDb,
  from: string,
  to: string,
): Promise<{ id: string; date: string }[]> {
  try {
    assertReadRange(from, to);
    return await db.transaction(async (tx) => {
      await topUpSessions(tx, to, localToday());
      const sessions = await tx.all<SessionRow>(
        `SELECT * FROM care_routine_occurrences WHERE date BETWEEN ? AND ? ORDER BY id`,
        [from, to],
      );
      return (await sessionsWithRoutines(tx, sessions)).map((session) => ({
        id: session.id,
        date: session.date,
      }));
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The banner's count from sessions already read: the day's sessions and shared's rule for "logged".
export function summarizeSessions(
  date: string,
  sessions: CareRoutineSession[],
): CareRoutineDaySummary {
  return {
    date,
    scheduled: sessions.length,
    logged: sessions.filter((session) =>
      isSessionLogged({ done: session.done, note: session.note }),
    ).length,
  };
}

// The banner's count, read from the database.
export async function getCareRoutineDaySummary(
  db: LocalDb,
  date: string,
): Promise<CareRoutineDaySummary> {
  try {
    return summarizeSessions(
      date,
      await db.transaction((tx) => careRoutinesForDateIn(tx, date)),
    );
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The stored routine and its sessions dated today or later. An unknown or malformed id is
// NOT_FOUND.
async function loadRoutineForEdit(
  db: LocalDb,
  id: string,
  today: string,
): Promise<{ stored: RoutineRow; rows: SessionRow[] }> {
  if (!isUuid(id)) throw notFound(ROUTINE_NOT_FOUND);
  const stored = await db.get<RoutineRow>(
    'SELECT * FROM care_routines WHERE id = ?',
    [id],
  );
  if (!stored) throw notFound(ROUTINE_NOT_FOUND);
  const rows = await db.all<SessionRow>(
    'SELECT * FROM care_routine_occurrences WHERE routine_id = ? AND date >= ?',
    [stored.id, today],
  );
  return { stored, rows };
}

// Shared's plan for `input`, as one call (R37): the plausible-today, blank-title, start-date and
// repeat checks, the edit rule and the planner are all there. The save and the preview both go
// through here, so the live line and the saved result cannot disagree.
function planRoutine(
  input: CareRoutineInput,
  today: string,
  loaded: { stored: RoutineRow; rows: SessionRow[] } | null,
) {
  return planCareRoutineSave({
    input: toSaveInput(input),
    stored: loaded && {
      routine: {
        startDate: loaded.stored.start_date,
        scheduleFrom: loaded.stored.schedule_from,
        endDate: loaded.stored.end_date,
        generatedThrough: loaded.stored.generated_through,
      },
      rows: loaded.rows.map(toExistingSession),
    },
    today,
    now: currentDate(),
  });
}

// What saving `input` would change, from the same planner as the save, writing nothing (the plan
// is only read from the stored rows). `id` null is the dry run of an add; an unknown id is
// NOT_FOUND.
export async function previewCareRoutineChange(
  db: LocalDb,
  id: string | null,
  input: CareRoutineInput,
  today: string = localToday(),
): Promise<CareRoutineChangePreview> {
  try {
    // The service refuses an implausible today before it looks for the routine.
    assertPlausibleToday(today, currentDate());
    const loaded = id === null ? null : await loadRoutineForEdit(db, id, today);
    const { plan } = planRoutine(input, today, loaded);
    const summary = summarizeOccurrencePlan(plan);
    return {
      firstChangedDate: summary.firstChangedDate,
      backfillFrom: summary.backfillFrom,
      nextOccurrence: summary.nextOccurrence,
      today: summary.today && {
        date: summary.today.date,
        timeOfDay: summary.today.timeOfDay,
        logged: summary.today.logged,
        change: summary.today.change.toUpperCase() as OccurrenceChange,
      },
    };
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Add (`existingId` null) or edit one routine in one transaction. The planner decides which
// session rows stay, go or are made and what the template stores; this only loads rows, asks for
// the plan and writes it. Stores `plan.*` and the cleaned template, never the raw input, so the
// column CHECKs hold. The saved record is read back inside the transaction: if that fails nothing
// is committed, so a retry cannot store the routine twice.
async function saveCareRoutine(
  db: LocalDb,
  existingId: string | null,
  input: CareRoutineInput,
  today: string,
): Promise<CareRoutine> {
  try {
    return await db.transaction(async (tx) => {
      const loaded =
        existingId === null
          ? null
          : await loadRoutineForEdit(tx, existingId, today);
      const { template, plan } = planRoutine(input, today, loaded);
      const rule = plan.rule!;
      const now = nowIso();
      const values: SqlParam[] = [
        template.title,
        template.category,
        plan.startDate,
        plan.scheduleFrom,
        template.timeOfDay,
        template.durationMinutes ?? null,
        template.instructions,
        rule.frequency,
        rule.interval,
        rule.weekdays ?? null,
        plan.generatedThrough,
      ];
      let id: string;
      if (loaded) {
        id = loaded.stored.id;
        await tx.run(
          `UPDATE care_routines SET
             title = ?, category = ?, start_date = ?, schedule_from = ?, time_of_day = ?,
             duration_minutes = ?, instructions = ?, repeat_frequency = ?, repeat_interval = ?,
             repeat_weekdays = ?, generated_through = ?, updated_at = ?
           WHERE id = ?`,
          [...values, now, id],
        );
        await deleteSessions(
          tx,
          (plan as SessionEditPlan).delete.map((row) => row.id),
        );
      } else {
        id = newId();
        await tx.run(
          `INSERT INTO care_routines
             (title, category, start_date, schedule_from, time_of_day, duration_minutes,
              instructions, repeat_frequency, repeat_interval, repeat_weekdays, generated_through,
              id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [...values, id, now, now],
        );
      }
      await insertSessions(tx, id, plan.insert);
      const saved = await tx.get<RoutineRow>(
        'SELECT * FROM care_routines WHERE id = ?',
        [id],
      );
      if (!saved) throw notFound(ROUTINE_NOT_FOUND);
      return toCareRoutine(
        saved,
        (await routinesWithLoggedSession(tx)).has(id),
      );
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Adds a routine with its session rows, from `input.scheduleFrom` (today, later, or up to a year
// back: past sessions are made unlogged).
export function createCareRoutine(
  db: LocalDb,
  input: CareRoutineInput,
  today: string = localToday(),
): Promise<CareRoutine> {
  return saveCareRoutine(db, null, input, today);
}

// Saves a full snapshot of the routine `id`: title and category show on every day, the rest
// applies from today on; logged sessions and past days stay.
export function updateCareRoutine(
  db: LocalDb,
  id: string,
  input: CareRoutineInput,
  today: string = localToday(),
): Promise<CareRoutine> {
  return saveCareRoutine(db, id, input, today);
}

// "End routine": ends the routine yesterday and deletes today's and later unlogged sessions; a
// session done today stays, past rows are never touched. A routine with no history is refused (it
// is removed instead).
export async function endCareRoutine(
  db: LocalDb,
  id: string,
  today: string = localToday(),
): Promise<{ id: string; endDate: string }> {
  try {
    assertPlausibleToday(today, currentDate());
    return await db.transaction(async (tx) => {
      const { stored, rows } = await loadRoutineForEdit(tx, id, today);
      const plan = planCareRoutineEnd({
        today,
        stored: {
          startDate: stored.start_date,
          scheduleFrom: stored.schedule_from,
          endDate: stored.end_date,
          generatedThrough: stored.generated_through,
        },
        rows: rows.map(toExistingSession),
      });
      await deleteSessions(
        tx,
        plan.delete.map((row) => row.id),
      );
      await tx.run(
        'UPDATE care_routines SET end_date = ?, updated_at = ? WHERE id = ?',
        [plan.endDate, nowIso(), id],
      );
      return { id, endDate: plan.endDate };
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Removes a routine and all its sessions (the foreign key cascades); refused when a session is
// logged. False for an unknown or malformed id (R-L34).
export async function deleteCareRoutine(
  db: LocalDb,
  id: string,
): Promise<boolean> {
  try {
    if (!isUuid(id)) return false;
    return await db.transaction(async (tx) => {
      const row = await tx.get(
        'SELECT 1 AS present FROM care_routines WHERE id = ?',
        [id],
      );
      if (!row) return false;
      // Shared's rule (alsli-lite-docs#109): a routine with any logged session is not removed, at
      // any clock. A date test alone fails after a clock set-back.
      const sessions = await tx.all<{ done: number; note: string | null }>(
        'SELECT done, note FROM care_routine_occurrences WHERE routine_id = ?',
        [id],
      );
      assertCareRoutineRemovable(
        sessions.map((s) => ({ done: s.done === 1, note: s.note })),
      );
      await tx.run('DELETE FROM care_routines WHERE id = ?', [id]);
      return true;
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Writes ONE column of one session, today or any earlier day (a day after today is refused with
// shared's message); the other column is never touched.
async function updateSession(
  db: LocalDb,
  occurrenceId: string,
  column: 'done' | 'note',
  valueOf: () => number | string | null,
): Promise<CareRoutineSession> {
  const today = localToday();
  try {
    assertPlausibleToday(today, currentDate());
    if (!isUuid(occurrenceId)) throw notFound(SESSION_NOT_FOUND);
    return await db.transaction(async (tx) => {
      const session = await tx.get<SessionRow>(
        'SELECT * FROM care_routine_occurrences WHERE id = ?',
        [occurrenceId],
      );
      if (!session) throw notFound(SESSION_NOT_FOUND);
      assertNotAfter(session.date, today);
      // As the service orders it: unknown id, then a day after today, then the value's own rule.
      await tx.run(
        `UPDATE care_routine_occurrences SET ${column} = ?, updated_at = ? WHERE id = ?`,
        [valueOf(), nowIso(), occurrenceId],
      );
      const updated = await tx.get<SessionRow>(
        'SELECT * FROM care_routine_occurrences WHERE id = ?',
        [occurrenceId],
      );
      const routine = await tx.get<RoutineRow>(
        'SELECT * FROM care_routines WHERE id = ?',
        [session.routine_id],
      );
      if (!updated || !routine) throw notFound(SESSION_NOT_FOUND);
      return toSession(
        updated,
        routine,
        (await routinesWithLoggedSession(tx)).has(routine.id),
      );
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Ticks or unticks one session. A note on the row is kept.
export function setCareRoutineDone(
  db: LocalDb,
  occurrenceId: string,
  done: boolean,
): Promise<CareRoutineSession> {
  return updateSession(db, occurrenceId, 'done', () => (done ? 1 : 0));
}

// Sets, replaces or clears (blank or null) the note of one session: trimmed, over 1000 characters
// refused with shared's message. `done` is not changed.
export function setCareRoutineNote(
  db: LocalDb,
  occurrenceId: string,
  note: string | null,
): Promise<CareRoutineSession> {
  return updateSession(db, occurrenceId, 'note', () =>
    normalizeSessionNote(note),
  );
}
