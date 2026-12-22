// The preview summary of an edit plan (ARCHITECTURE.md §7.3 "The preview", R13, R24): what the live
// line on an add or edit sheet reads. A thin read of the plan the save would apply, so the line and
// the saved result cannot disagree. The wording is each sheet's story (R35).
//
// Pure and dependency-free on purpose: copied unchanged into the local-only app (§7.4, R37).

import { isDoseLogged, isSessionLogged, isVisitLogged } from './logged';
import {
  DoseEditPlan,
  ExistingSession,
  ExistingVisit,
  PrepNotesMove,
  SessionEditPlan,
  VisitEditPlan,
} from './occurrencePlan';

/** Maps to the GraphQL enums DoseChange / OccurrenceChange (KEPT_LOGGED ...). */
export type RowChange =
  'kept_logged' | 'unchanged' | 'replaced' | 'added' | 'removed';

export interface PlannedDose {
  timeOfDay: string;
  /** After the save ('removed': before). */
  dosage: string;
  taken: boolean;
  change: RowChange;
}

export interface DosePlanSummary {
  /** The earliest date with a row deleted or inserted; null = labels only. */
  firstChangedDate: string | null;
  /** Today's doses after the save, plus removed ones, by time. */
  today: PlannedDose[];
  /** The first dose day after today. */
  nextOccurrence: string | null;
  /** The earliest inserted row before today (R14). */
  backfillFrom: string | null;
}

export interface PlannedOccurrence {
  date: string;
  /** After the save ('removed': before). */
  timeOfDay: string;
  logged: boolean;
  /** A kept visit that only receives prep notes is 'unchanged'. */
  change: RowChange;
}

export interface OccurrencePlanSummary {
  /** Also counts a prepNotesUpdates entry on a kept visit. */
  firstChangedDate: string | null;
  /** Today's session / visit after the save, or the removed one; null if none either way. */
  today: PlannedOccurrence | null;
  /** The first occurrence after today, after the save. */
  nextOccurrence: string | null;
  backfillFrom: string | null;
  /** [] for care routines. */
  prepNotesMoves: PrepNotesMove[];
}

function earliest(dates: string[]): string | null {
  let first: string | null = null;
  for (const date of dates) if (first === null || date < first) first = date;
  return first;
}

function backfillFrom(
  today: string,
  inserted: { date: string }[],
): string | null {
  return earliest(
    inserted.map((row) => row.date).filter((date) => date < today),
  );
}

/** The medication preview (R13, R24). */
export function summarizeDosePlan(plan: DoseEditPlan): DosePlanSummary {
  const { today } = plan;
  const deletedToday = plan.delete.filter((row) => row.date === today);
  const insertedToday = plan.insert.filter((row) => row.date === today);
  const insertedTimes = new Set(insertedToday.map((row) => row.timeOfDay));
  const deletedTimes = new Set(deletedToday.map((row) => row.timeOfDay));

  const doses: PlannedDose[] = [
    ...plan.keep
      .filter((row) => row.date === today)
      .map((row): PlannedDose => {
        const taken = isDoseLogged(row);
        return {
          timeOfDay: row.timeOfDay,
          dosage: row.dosage,
          taken,
          change: taken ? 'kept_logged' : 'unchanged',
        };
      }),
    ...insertedToday.map((row): PlannedDose => ({
      timeOfDay: row.timeOfDay,
      dosage: row.dosage,
      taken: false,
      change: deletedTimes.has(row.timeOfDay) ? 'replaced' : 'added',
    })),
    ...deletedToday
      .filter((row) => !insertedTimes.has(row.timeOfDay))
      .map((row): PlannedDose => ({
        timeOfDay: row.timeOfDay,
        dosage: row.dosage,
        taken: false,
        change: 'removed',
      })),
  ].sort((a, b) =>
    a.timeOfDay < b.timeOfDay ? -1 : a.timeOfDay > b.timeOfDay ? 1 : 0,
  );

  return {
    firstChangedDate: earliest(
      [...plan.delete, ...plan.insert].map((row) => row.date),
    ),
    today: doses,
    nextOccurrence: plan.nextOccurrence,
    backfillFrom: backfillFrom(today, plan.insert),
  };
}

function isVisitPlan(
  plan: SessionEditPlan | VisitEditPlan,
): plan is VisitEditPlan {
  return 'prepNotesMoves' in plan;
}

/** The care routine and appointment previews. The day is the slot, so today has at most one row. */
export function summarizeOccurrencePlan(
  plan: SessionEditPlan | VisitEditPlan,
): OccurrencePlanSummary {
  const { today } = plan;
  const visits = isVisitPlan(plan);
  const isLogged = (row: ExistingSession | ExistingVisit): boolean =>
    visits
      ? isVisitLogged(row as ExistingVisit)
      : isSessionLogged(row as ExistingSession);

  const keptToday = plan.keep.find((row) => row.date === today);
  const insertedToday = plan.insert.find((row) => row.date === today);
  const deletedToday = plan.delete.find((row) => row.date === today);

  let todayRow: PlannedOccurrence | null = null;
  if (keptToday !== undefined) {
    const logged = isLogged(keptToday);
    todayRow = {
      date: today,
      timeOfDay: keptToday.timeOfDay,
      logged,
      change: logged ? 'kept_logged' : 'unchanged',
    };
  } else if (insertedToday !== undefined) {
    todayRow = {
      date: today,
      timeOfDay: insertedToday.timeOfDay,
      logged: false,
      change: deletedToday !== undefined ? 'replaced' : 'added',
    };
  } else if (deletedToday !== undefined) {
    todayRow = {
      date: today,
      timeOfDay: deletedToday.timeOfDay,
      logged: false,
      change: 'removed',
    };
  }

  const changedDates = [...plan.delete, ...plan.insert].map((row) => row.date);
  if (visits) {
    const updated = new Set(plan.prepNotesUpdates.map((update) => update.id));
    for (const row of plan.keep)
      if (updated.has(row.id)) changedDates.push(row.date);
  }

  return {
    firstChangedDate: earliest(changedDates),
    today: todayRow,
    nextOccurrence: plan.nextOccurrence,
    backfillFrom: backfillFrom(today, plan.insert),
    prepNotesMoves: visits ? plan.prepNotesMoves : [],
  };
}
