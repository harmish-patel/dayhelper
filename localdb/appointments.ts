// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import { addDays } from '@alsli-lite/shared/dist/date/calendar';
import { assertReadRange } from '@alsli-lite/shared/dist/date/limits';
import { assertNotAfter } from '@alsli-lite/shared/dist/date/today';
import {
  isVisitLogged,
  splitVisits,
  visitNeedsOutcome,
  type VisitOutcome as StoredOutcome,
} from '@alsli-lite/shared/dist/occurrence/logged';
import {
  upcomingAppointments,
  visitsRemaining,
} from '@alsli-lite/shared/dist/occurrence/nextVisit';
import {
  type ExistingVisit,
  type NewVisit,
  type VisitEditPlan,
} from '@alsli-lite/shared/dist/occurrence/occurrencePlan';
import {
  planAppointmentSave,
  ruleOf,
  type AppointmentSaveInput,
} from '@alsli-lite/shared/dist/occurrence/planSave';
import { summarizeOccurrencePlan } from '@alsli-lite/shared/dist/occurrence/planSummary';
import { normalizePrepNotes } from '@alsli-lite/shared/dist/occurrence/prepNotes';
import { maskToWeekdays } from '@alsli-lite/shared/dist/occurrence/recurrence';
import { planAppointmentTopUp } from '@alsli-lite/shared/dist/occurrence/topUp';
import { normalizeVisitSummary } from '@alsli-lite/shared/dist/occurrence/visitSummary';
import { orderVisits } from '@alsli-lite/shared/dist/occurrence/visitOrder';

import type {
  AppointmentInput,
  Modality,
  OccurrenceChange,
  RepeatFrequency,
  VisitOutcome,
  Weekday,
} from '../gql/graphql';
import { currentDate, localToday, nowIso } from './clock';
import { LocalDataError, toLocalDataError } from './errors';
import { isUuid, newId } from './ids';
import type { LocalDb, SqlParam } from './sqlite';

// The appointments domain of the phone's database: one function per operation of the appointments
// service (queries.ts, mutations.ts, appointmentPreview.ts, visitLog.ts, prepNotes.ts), with the
// service's rules from `@alsli-lite/shared` and the service's messages. Records carry the GraphQL
// field names and enum spellings the screens already use; SQLite stores the enums in lowercase and
// the weekdays as a bit mask. `today` is always the phone's own date (`localToday()`, never
// input) and `now` for shared's rules is `currentDate()`, so a test that fixes the
// clock fixes both. Every failure leaves as a LocalDataError.

// The tables a write of appointments changes (store.ts re-runs the readers of these).
export const APPOINTMENT_TABLES = [
  'appointments',
  'appointment_occurrences',
] as const;

// The template as the screens read it (GraphQL `Appointment`); `repeat` is null for a one-off.
export type Appointment = {
  id: string;
  title: string;
  notes: string | null;
  startDate: string;
  scheduleFrom: string;
  timeOfDay: string;
  providerName: string;
  location: string;
  modality: Modality;
  repeat: {
    frequency: RepeatFrequency;
    interval: number;
    weekdays: Weekday[];
    endsOn: string | null;
    occurrenceCount: number | null;
  } | null;
};

// One visit's own fields (GraphQL `AppointmentOccurrence`), as they applied that day.
type VisitFields = {
  id: string;
  date: string;
  timeOfDay: string;
  providerName: string;
  location: string;
  modality: Modality;
  outcome: VisitOutcome | null;
  visitSummary: string | null;
  prepNotes: string | null;
  logged: boolean;
};

// A row of the upcoming list: the appointment's next visit.
export type UpcomingVisit = VisitFields & {
  appointment: Appointment & { visitsRemaining: number | null };
};

// A row of the past list.
export type PastVisit = VisitFields & {
  needsOutcome: boolean;
  appointment: Appointment;
};

// A visit with its template, as a log or a prep-note write returns it.
export type AppointmentVisit = VisitFields & { appointment: Appointment };

// The Appointments card's count (GraphQL `AppointmentDaySummary`).
export type AppointmentDaySummary = {
  date: string;
  scheduled: number;
  logged: number;
};

// What saving an appointment would change (GraphQL `AppointmentChangePreview`).
export type AppointmentChangePreview = {
  firstChangedDate: string | null;
  backfillFrom: string | null;
  nextOccurrence: string | null;
  today: {
    date: string;
    timeOfDay: string;
    logged: boolean;
    change: OccurrenceChange;
  } | null;
  prepNotesMoves: { fromDate: string; toDate: string | null }[];
};

type AppointmentRow = {
  id: string;
  title: string;
  provider_name: string;
  modality: string;
  location: string;
  notes: string | null;
  start_date: string;
  schedule_from: string;
  time_of_day: string;
  repeat_frequency: string | null;
  repeat_interval: number | null;
  repeat_weekdays: number | null;
  repeat_ends_on: string | null;
  repeat_count: number | null;
  generated_through: string;
  created_at: string;
  updated_at: string;
};

type VisitRow = {
  id: string;
  appointment_id: string;
  date: string;
  time_of_day: string;
  provider_name: string;
  location: string;
  modality: string;
  outcome: string | null;
  visit_summary: string | null;
  prep_notes: string | null;
};

const APPOINTMENT_NOT_FOUND = 'Appointment not found';
const VISIT_NOT_FOUND = 'Appointment visit not found';

// Weekday 0 (Sunday) to 6 (Saturday), what shared's weekdays take.
export const WEEKDAYS: Weekday[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

function notFound(message: string): LocalDataError {
  return new LocalDataError('NOT_FOUND', message);
}

function storedRepeatOf(row: AppointmentRow) {
  return {
    frequency: row.repeat_frequency as
      'daily' | 'weekly' | 'monthly' | 'yearly' | null,
    interval: row.repeat_interval,
    weekdays: row.repeat_weekdays,
    endsOn: row.repeat_ends_on,
    occurrenceCount: row.repeat_count,
  };
}

function toAppointment(row: AppointmentRow): Appointment {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    startDate: row.start_date,
    scheduleFrom: row.schedule_from,
    timeOfDay: row.time_of_day,
    providerName: row.provider_name,
    location: row.location,
    modality: row.modality.toUpperCase() as Modality,
    repeat:
      row.repeat_frequency === null || row.repeat_interval === null
        ? null
        : {
            frequency: row.repeat_frequency.toUpperCase() as RepeatFrequency,
            interval: row.repeat_interval,
            weekdays: maskToWeekdays(row.repeat_weekdays).map(
              (day) => WEEKDAYS[day]!,
            ),
            endsOn: row.repeat_ends_on,
            occurrenceCount: row.repeat_count,
          },
  };
}

function loggedFields(row: VisitRow) {
  return {
    outcome: row.outcome as StoredOutcome | null,
    visitSummary: row.visit_summary,
  };
}

function toVisitFields(row: VisitRow): VisitFields {
  return {
    id: row.id,
    date: row.date,
    timeOfDay: row.time_of_day,
    providerName: row.provider_name,
    location: row.location,
    modality: row.modality.toUpperCase() as Modality,
    outcome: (row.outcome?.toUpperCase() ?? null) as VisitOutcome | null,
    visitSummary: row.visit_summary,
    prepNotes: row.prep_notes,
    logged: isVisitLogged(loggedFields(row)),
  };
}

function toExistingVisit(row: VisitRow): ExistingVisit {
  return {
    id: row.id,
    date: row.date,
    timeOfDay: row.time_of_day,
    providerName: row.provider_name,
    location: row.location,
    modality: row.modality,
    outcome: row.outcome as StoredOutcome | null,
    visitSummary: row.visit_summary,
    prepNotes: row.prep_notes,
  };
}

// The sheet's input as shared's planner takes it: the stored spellings (lowercase enums, weekdays
// as numbers), as the service's GraphQL enum mapping gives it.
function toSaveInput(input: AppointmentInput): AppointmentSaveInput {
  return {
    title: input.title,
    notes: input.notes ?? null,
    scheduleFrom: input.scheduleFrom,
    timeOfDay: input.timeOfDay,
    providerName: input.providerName,
    location: input.location,
    modality: input.modality.toLowerCase(),
    repeat: input.repeat
      ? {
          frequency: input.repeat.frequency.toLowerCase() as
            'daily' | 'weekly' | 'monthly' | 'yearly',
          interval: input.repeat.interval,
          weekdays: input.repeat.weekdays?.map((day) => WEEKDAYS.indexOf(day)),
          endsOn: input.repeat.endsOn ?? null,
          occurrenceCount: input.repeat.occurrenceCount ?? null,
        }
      : null,
  };
}

// Rows per INSERT: ten columns each (500 variables), well under SQLite's variable limit.
const INSERT_CHUNK = 50;

// Inserts visit rows with the slot as the guard: a date that already has a row keeps it.
async function insertVisits(
  tx: LocalDb,
  appointmentId: string,
  visits: NewVisit[],
): Promise<void> {
  const now = nowIso();
  for (let i = 0; i < visits.length; i += INSERT_CHUNK) {
    const chunk = visits.slice(i, i + INSERT_CHUNK);
    const params: SqlParam[] = [];
    for (const visit of chunk) {
      params.push(
        newId(),
        appointmentId,
        visit.date,
        visit.timeOfDay,
        visit.providerName,
        visit.location,
        visit.modality,
        visit.prepNotes,
        now,
        now,
      );
    }
    await tx.run(
      `INSERT INTO appointment_occurrences
         (id, appointment_id, date, time_of_day, provider_name, location, modality, prep_notes,
          created_at, updated_at)
       VALUES ${chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}
       ON CONFLICT (appointment_id, date) DO NOTHING`,
      params,
    );
  }
}

async function deleteVisits(tx: LocalDb, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += INSERT_CHUNK) {
    const chunk = ids.slice(i, i + INSERT_CHUNK);
    await tx.run(
      `DELETE FROM appointment_occurrences WHERE id IN (${chunk.map(() => '?').join(', ')})`,
      chunk,
    );
  }
}

// Top-up on read (the service's topUpVisits): makes sure each appointment in `throughById` has
// visit rows through its date. Shared's planAppointmentTopUp says which rows are missing and how
// far they reach (within the read limit); they are inserted with the slot as the guard and
// `generated_through` records how far it got. Runs inside the caller's transaction. It is not a
// write that refreshes readers: every reader would make the same rows.
async function topUpVisits(
  tx: LocalDb,
  throughById: Map<string, string>,
  today: string,
): Promise<void> {
  for (const [id, through] of [...throughById].sort((a, b) =>
    a[0] < b[0] ? -1 : 1,
  )) {
    const appointment = await tx.get<AppointmentRow>(
      'SELECT * FROM appointments WHERE id = ?',
      [id],
    );
    if (!appointment) continue;
    const plan = planAppointmentTopUp({
      appointment: {
        scheduleFrom: appointment.schedule_from,
        rule: ruleOf(storedRepeatOf(appointment)),
        timeOfDay: appointment.time_of_day,
        providerName: appointment.provider_name,
        location: appointment.location,
        modality: appointment.modality,
        generatedThrough: appointment.generated_through,
      },
      through,
      today,
    });
    if (!plan) continue;
    await insertVisits(tx, appointment.id, plan.rows);
    await tx.run('UPDATE appointments SET generated_through = ? WHERE id = ?', [
      plan.generatedThrough,
      appointment.id,
    ]);
  }
}

// Tops up every repeating appointment that can still gain visits through `through` (the service's
// "behind" query, then topUpVisits; shared's plan has the final say). Inside the caller's
// transaction.
async function topUpSeriesThrough(
  tx: LocalDb,
  through: string,
  today: string,
): Promise<void> {
  const behind = await tx.all<{ id: string }>(
    `SELECT id FROM appointments
      WHERE generated_through < ? AND repeat_frequency IS NOT NULL
        AND (repeat_ends_on IS NULL OR repeat_ends_on > generated_through)`,
    [through],
  );
  await topUpVisits(tx, new Map(behind.map((row) => [row.id, through])), today);
}

// A day's visits with their templates, inside the caller's open transaction: tops up first, then
// reads, by time of day (the service's plain stored order, then id). For a caller that reads
// several domains in one transaction (the Journal's day view); transactions do not nest.
export async function appointmentsForDateIn(
  tx: LocalDb,
  date: string,
): Promise<AppointmentVisit[]> {
  // A well-formed but impossible date (2026-02-30) is refused here; SQLite would not.
  addDays(date, 0);
  await topUpSeriesThrough(tx, date, localToday());
  const visits = await tx.all<VisitRow>(
    'SELECT * FROM appointment_occurrences WHERE date = ? ORDER BY time_of_day, id',
    [date],
  );
  const appointments = await tx.all<AppointmentRow>(
    `SELECT * FROM appointments
      WHERE id IN (SELECT appointment_id FROM appointment_occurrences WHERE date = ?)`,
    [date],
  );
  const byId = new Map(appointments.map((a) => [a.id, a]));
  return visits.flatMap((visit) => {
    const appointment = byId.get(visit.appointment_id);
    return appointment ? [toAppointmentVisit({ visit, appointment })] : [];
  });
}

// A day's visits by time of day, topped up first. The app reads days through getJournalDayView;
// this stays as the public reader for tests and parity with the other areas.
export async function getAppointmentsForDate(
  db: LocalDb,
  date: string,
): Promise<AppointmentVisit[]> {
  try {
    return await db.transaction((tx) => appointmentsForDateIn(tx, date));
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The Appointments card's "<logged>/<scheduled> logged": counted from the same rows as the cards
// with shared's rule for "logged" (R-L25).
export function summarizeVisits(
  date: string,
  visits: { outcome: VisitOutcome | null; visitSummary: string | null }[],
): AppointmentDaySummary {
  return {
    date,
    scheduled: visits.length,
    logged: visits.filter((visit) =>
      isVisitLogged({
        outcome: (visit.outcome?.toLowerCase() ?? null) as StoredOutcome | null,
        visitSummary: visit.visitSummary,
      }),
    ).length,
  };
}

// The same count, read from the database. Used by tests; the app counts with summarizeVisits.
export async function getAppointmentDaySummary(
  db: LocalDb,
  date: string,
): Promise<AppointmentDaySummary> {
  try {
    return summarizeVisits(
      date,
      await db.transaction((tx) => appointmentsForDateIn(tx, date)),
    );
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The dates (with ids) of the visits dated in `from`..`to`, inclusive, for the Journal's week
// strip. Tops up through `to` first, in the same transaction, as the service does (a repeating
// appointment shows its dot the same way in both apps). At most 366 days. Like any top-up it
// writes no refresh.
export async function getAppointmentOccurrencesInRange(
  db: LocalDb,
  from: string,
  to: string,
): Promise<{ id: string; date: string }[]> {
  try {
    assertReadRange(from, to);
    return await db.transaction(async (tx) => {
      await topUpSeriesThrough(tx, to, localToday());
      const visits = await tx.all<VisitRow>(
        `SELECT o.* FROM appointment_occurrences o
           JOIN appointments a ON a.id = o.appointment_id
          WHERE o.date BETWEEN ? AND ?
          ORDER BY o.date, o.time_of_day, o.id`,
        [from, to],
      );
      return visits.map((visit) => ({ id: visit.id, date: visit.date }));
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Started earliest first, the order of the template list.
const APPOINTMENT_ORDER = 'start_date, created_at, id';

// Each appointment's next visit, soonest first. Shared picks the date and the order from the
// templates and the row dated today (the only row it reads); the data layer makes a missing row,
// then reads the rows. A next visit past the read limit has no row and is left out.
export async function getUpcomingAppointments(
  db: LocalDb,
): Promise<UpcomingVisit[]> {
  const today = localToday();
  try {
    return await db.transaction(async (tx) => {
      const templates = await tx.all<AppointmentRow>(
        `SELECT * FROM appointments ORDER BY ${APPOINTMENT_ORDER}`,
      );
      const todays = await tx.all<VisitRow>(
        'SELECT * FROM appointment_occurrences WHERE date = ?',
        [today],
      );
      const todayById = new Map(todays.map((v) => [v.appointment_id, v]));
      const scheduled = templates.map((template) => {
        const visit = todayById.get(template.id);
        return {
          title: template.title,
          scheduleFrom: template.schedule_from,
          rule: ruleOf(storedRepeatOf(template)),
          timeOfDay: template.time_of_day,
          visits: visit
            ? [
                {
                  date: visit.date,
                  outcome: visit.outcome as StoredOutcome | null,
                  visitSummary: visit.visit_summary,
                },
              ]
            : [],
          row: template,
        };
      });
      const upcoming = upcomingAppointments(scheduled, today);

      const needed = new Map<string, string>();
      for (const entry of upcoming) {
        if (entry.appointment.row.generated_through < entry.date) {
          needed.set(entry.appointment.row.id, entry.date);
        }
      }
      await topUpVisits(tx, needed, today);

      const results: UpcomingVisit[] = [];
      for (const entry of upcoming) {
        const visit = await tx.get<VisitRow>(
          'SELECT * FROM appointment_occurrences WHERE appointment_id = ? AND date = ?',
          [entry.appointment.row.id, entry.date],
        );
        if (!visit) continue;
        const { appointment } = entry;
        results.push({
          ...toVisitFields(visit),
          appointment: {
            ...toAppointment(appointment.row),
            // Only for a series that ends after N visits.
            visitsRemaining:
              appointment.rule === null ||
              appointment.rule.occurrenceCount == null
                ? null
                : visitsRemaining(appointment, today),
          },
        });
      }
      return results;
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Every visit dated today or earlier with its template, past ones only (shared decides: today's
// only once logged), newest first (date, then time, then title A to Z).
async function readPastVisits(
  db: LocalDb,
  today: string,
): Promise<{ visit: VisitRow; appointment: AppointmentRow }[]> {
  const visits = await db.all<VisitRow>(
    'SELECT * FROM appointment_occurrences WHERE date <= ?',
    [today],
  );
  const appointments = await db.all<AppointmentRow>(
    `SELECT * FROM appointments
      WHERE id IN (SELECT appointment_id FROM appointment_occurrences WHERE date <= ?)`,
    [today],
  );
  const byId = new Map(appointments.map((a) => [a.id, a]));
  const rows = visits.map((visit) => ({
    visit,
    appointment: byId.get(visit.appointment_id)!,
  }));
  const { past } = splitVisits(
    rows.map((r) => ({
      ...r,
      date: r.visit.date,
      ...loggedFields(r.visit),
    })),
    today,
  );
  return orderVisits(
    past.map((p) => ({
      ...p,
      title: p.appointment.title,
      timeOfDay: p.visit.time_of_day,
    })),
    'newest_first',
  ).map(({ visit, appointment }) => ({ visit, appointment }));
}

// Every past visit, newest first, a series giving one row per past date, each with whether it
// "needs an outcome log".
export async function getPastAppointmentOccurrences(
  db: LocalDb,
): Promise<PastVisit[]> {
  const today = localToday();
  try {
    const past = await readPastVisits(db, today);
    return past.map(({ visit, appointment }) => ({
      ...toVisitFields(visit),
      needsOutcome: visitNeedsOutcome(
        { date: visit.date, ...loggedFields(visit) },
        today,
      ),
      appointment: toAppointment(appointment),
    }));
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// How many of the past visits have nothing logged: the same rows and rule as the "Needs outcome
// log" chip, so the banner and the chips cannot disagree.
export async function getVisitsNeedingOutcomeCount(
  db: LocalDb,
): Promise<number> {
  const today = localToday();
  try {
    const past = await readPastVisits(db, today);
    return past.filter(({ visit }) =>
      visitNeedsOutcome({ date: visit.date, ...loggedFields(visit) }, today),
    ).length;
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// The stored template and its visits dated today or later, then shared's plan for `input`: the
// plausible-today and start-date checks, the repeat rule and the planner are all there (R37). The
// save and the preview both go through here, so the live line and the saved result cannot
// disagree. An unknown or malformed id is NOT_FOUND, before the input is looked at.
async function loadAppointmentPlan(
  db: LocalDb,
  existingId: string | null,
  input: AppointmentInput,
  today: string,
): Promise<{ stored: AppointmentRow | null; plan: VisitEditPlan }> {
  let stored: AppointmentRow | null = null;
  let visits: VisitRow[] = [];
  if (existingId !== null) {
    if (!isUuid(existingId)) throw notFound(APPOINTMENT_NOT_FOUND);
    stored =
      (await db.get<AppointmentRow>('SELECT * FROM appointments WHERE id = ?', [
        existingId,
      ])) ?? null;
    if (!stored) throw notFound(APPOINTMENT_NOT_FOUND);
    visits = await db.all<VisitRow>(
      'SELECT * FROM appointment_occurrences WHERE appointment_id = ? AND date >= ?',
      [stored.id, today],
    );
  }
  const { plan } = planAppointmentSave({
    input: toSaveInput(input),
    stored: stored && {
      appointment: {
        startDate: stored.start_date,
        scheduleFrom: stored.schedule_from,
        generatedThrough: stored.generated_through,
      },
      rows: visits.map(toExistingVisit),
    },
    today,
    now: currentDate(),
  });
  return { stored, plan };
}

// What saving `input` would change, from the same planner as the save, writing nothing. `id` null
// is the dry run of an add.
export async function previewAppointmentChange(
  db: LocalDb,
  id: string | null,
  input: AppointmentInput,
): Promise<AppointmentChangePreview> {
  const today = localToday();
  try {
    const { plan } = await loadAppointmentPlan(db, id, input, today);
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
      prepNotesMoves: summary.prepNotesMoves.map((move) => ({
        fromDate: move.fromDate,
        toDate: move.toDate,
      })),
    };
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Add (`existingId` null) or edit one appointment in one transaction. The planner decides which
// visit rows stay, go or are made, which prep notes move and what the template stores; this only
// loads rows, asks for the plan and writes it. Stores `plan.*`, never the raw input, so the
// column CHECKs hold. The saved record is read back inside the transaction: if that fails nothing
// is committed, so a retry cannot store the appointment twice.
async function saveAppointment(
  db: LocalDb,
  existingId: string | null,
  input: AppointmentInput,
): Promise<Appointment> {
  const today = localToday();
  try {
    return await db.transaction(async (tx) => {
      const { stored, plan } = await loadAppointmentPlan(
        tx,
        existingId,
        input,
        today,
      );
      const rule = plan.rule;
      const now = nowIso();
      const values: SqlParam[] = [
        input.title,
        input.notes ?? null,
        plan.startDate,
        plan.scheduleFrom,
        input.timeOfDay,
        input.providerName,
        input.location,
        input.modality.toLowerCase(),
        rule?.frequency ?? null,
        rule?.interval ?? null,
        rule?.weekdays ?? null,
        rule?.endsOn ?? null,
        rule?.occurrenceCount ?? null,
        plan.generatedThrough,
      ];
      let id: string;
      if (stored) {
        id = stored.id;
        await tx.run(
          `UPDATE appointments SET
             title = ?, notes = ?, start_date = ?, schedule_from = ?, time_of_day = ?,
             provider_name = ?, location = ?, modality = ?, repeat_frequency = ?,
             repeat_interval = ?, repeat_weekdays = ?, repeat_ends_on = ?, repeat_count = ?,
             generated_through = ?, updated_at = ?
           WHERE id = ?`,
          [...values, now, id],
        );
        await deleteVisits(
          tx,
          plan.delete.map((visit) => visit.id),
        );
        for (const update of plan.prepNotesUpdates) {
          await tx.run(
            'UPDATE appointment_occurrences SET prep_notes = ?, updated_at = ? WHERE id = ?',
            [update.prepNotes, now, update.id],
          );
        }
      } else {
        id = newId();
        await tx.run(
          `INSERT INTO appointments
             (title, notes, start_date, schedule_from, time_of_day, provider_name, location,
              modality, repeat_frequency, repeat_interval, repeat_weekdays, repeat_ends_on,
              repeat_count, generated_through, id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [...values, id, now, now],
        );
      }
      await insertVisits(tx, id, plan.insert);
      const saved = await tx.get<AppointmentRow>(
        'SELECT * FROM appointments WHERE id = ?',
        [id],
      );
      if (!saved) throw notFound(APPOINTMENT_NOT_FOUND);
      return toAppointment(saved);
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Adds a one-off or a repeating appointment with its visit rows, from `input.scheduleFrom` (a
// series also back-fills the visits since its start date, up to a year).
export function createAppointment(
  db: LocalDb,
  input: AppointmentInput,
): Promise<Appointment> {
  return saveAppointment(db, null, input);
}

// Saves a full snapshot of the appointment `id` (the template's id, not a visit's): logged past
// visits and their notes stay, future unlogged visits follow the new schedule, and prep notes of
// replaced visits move to the new ones.
export function updateAppointment(
  db: LocalDb,
  id: string,
  input: AppointmentInput,
): Promise<Appointment> {
  return saveAppointment(db, id, input);
}

async function readVisit(
  tx: LocalDb,
  occurrenceId: string,
): Promise<{ visit: VisitRow; appointment: AppointmentRow }> {
  if (!isUuid(occurrenceId)) throw notFound(VISIT_NOT_FOUND);
  const visit = await tx.get<VisitRow>(
    'SELECT * FROM appointment_occurrences WHERE id = ?',
    [occurrenceId],
  );
  if (!visit) throw notFound(VISIT_NOT_FOUND);
  const appointment = await tx.get<AppointmentRow>(
    'SELECT * FROM appointments WHERE id = ?',
    [visit.appointment_id],
  );
  if (!appointment) throw notFound(VISIT_NOT_FOUND);
  return { visit, appointment };
}

function toAppointmentVisit({
  visit,
  appointment,
}: {
  visit: VisitRow;
  appointment: AppointmentRow;
}): AppointmentVisit {
  return { ...toVisitFields(visit), appointment: toAppointment(appointment) };
}

// Replaces both logged fields of one visit, today or any earlier day, any number of times: the
// outcome as given (null = none) and the summary cleaned by the shared rule (blank = none). A
// visit dated after today is refused with the shared rule's message.
export async function logAppointmentOutcome(
  db: LocalDb,
  occurrenceId: string,
  outcome: VisitOutcome | null,
  visitSummary: string | null,
): Promise<AppointmentVisit> {
  const today = localToday();
  try {
    return await db.transaction(async (tx) => {
      const found = await readVisit(tx, occurrenceId);
      assertNotAfter(found.visit.date, today);
      const summary = normalizeVisitSummary(visitSummary);
      await tx.run(
        'UPDATE appointment_occurrences SET outcome = ?, visit_summary = ?, updated_at = ? WHERE id = ?',
        [outcome?.toLowerCase() ?? null, summary, nowIso(), occurrenceId],
      );
      return toAppointmentVisit(await readVisit(tx, occurrenceId));
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}

// Sets, replaces or clears (blank or null) the prep note of ONE visit, past, today or future. It
// never changes whether the visit counts as logged (R-L19).
export async function setAppointmentPrepNotes(
  db: LocalDb,
  occurrenceId: string,
  prepNotes: string | null,
): Promise<AppointmentVisit> {
  try {
    return await db.transaction(async (tx) => {
      await readVisit(tx, occurrenceId);
      const notes = normalizePrepNotes(prepNotes);
      await tx.run(
        'UPDATE appointment_occurrences SET prep_notes = ?, updated_at = ? WHERE id = ?',
        [notes, nowIso(), occurrenceId],
      );
      return toAppointmentVisit(await readVisit(tx, occurrenceId));
    });
  } catch (error) {
    throw toLocalDataError(error);
  }
}
