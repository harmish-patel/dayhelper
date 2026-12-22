// Which medications a day lists, in what order, and whether one is still active (alsli-lite-docs#73;
// R37; R-L21, R-L22, R-L23): the same rules for the service and the local app. Pure, no database:
// the caller loads the rows and passes them in.
import { InvalidInputError } from '../date/errors';
import { assertDate } from '../occurrence/recurrence';

/** What the order needs from one medication. Extra fields on your own object are fine. */
export interface OrderableMedication {
  /** "YYYY-MM-DD", a real date. */
  startDate: string;
  /** ISO 8601 UTC text (`toISOString()`), compared as plain text. */
  createdAt: string;
  id: string;
}

/** One dose row of a day: only these fields are read; extras on your own object are kept. */
export interface DayDoseRow {
  medicationId: string;
  /** "YYYY-MM-DD". */
  date: string;
  /** "HH:MM" (24 h), with a leading zero. */
  timeOfDay: string;
}

/** One day note of a medication. */
export interface DayNoteRow {
  medicationId: string;
  /** "YYYY-MM-DD". */
  date: string;
  note: string;
}

/** A medication listed on a day: the medication, that day's doses by time, that day's note. */
export type MedicationOnDate<M, D> = M & { doses: D[]; note: string | null };

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * A new array of the same objects in the one medication order (R-L22): startDate, then createdAt,
 * then id. Plain text comparison, not locale aware, so Node and Hermes agree. Two rows created in
 * the same millisecond fall through to `id`. The input is not changed.
 */
export function orderMedications<T extends OrderableMedication>(
  medications: readonly T[],
): T[] {
  return [...medications].sort(
    (a, b) =>
      compareText(a.startDate, b.startDate) ||
      compareText(a.createdAt, b.createdAt) ||
      compareText(a.id, b.id),
  );
}

/**
 * The medications a day lists (R-L21): only those with at least one dose row on `date`, in
 * `orderMedications` order, each with that day's doses by timeOfDay and that day's note (or null).
 * Rows and notes for other dates are ignored. A medication that had not started, or had ended, has
 * no row that day, so it is not listed: there is no started/ended check here. Throws
 * InvalidInputError for a date that is not real. The inputs are not changed.
 */
export function medicationsOnDate<
  M extends OrderableMedication,
  D extends DayDoseRow,
>(
  medications: readonly M[],
  doses: readonly D[],
  notes: readonly DayNoteRow[],
  date: string,
): MedicationOnDate<M, D>[] {
  assertDate(date, 'date');
  const dosesOfDay = new Map<string, D[]>();
  for (const dose of doses) {
    if (dose.date !== date) continue;
    const list = dosesOfDay.get(dose.medicationId);
    if (list) list.push(dose);
    else dosesOfDay.set(dose.medicationId, [dose]);
  }
  const noteOfDay = new Map<string, string>();
  for (const n of notes) {
    if (n.date === date) noteOfDay.set(n.medicationId, n.note);
  }
  return orderMedications(medications.filter((m) => dosesOfDay.has(m.id))).map(
    (m) => ({
      ...m,
      doses: [...(dosesOfDay.get(m.id) as D[])].sort((a, b) =>
        compareText(a.timeOfDay, b.timeOfDay),
      ),
      note: noteOfDay.get(m.id) ?? null,
    }),
  );
}

/**
 * Whether a medication or care routine is still active on `today` (R-L23): true when it has no end
 * date or the end date is today or later. There is no start check: one that starts later is still
 * shown. Throws InvalidInputError for an end date or a `today` that is not a real date.
 */
export function isActiveOn(endDate: string | null, today: string): boolean {
  assertDate(today, 'date');
  if (endDate === null) return true;
  if (typeof endDate !== 'string') {
    throw new InvalidInputError('endDate is not a valid date.');
  }
  assertDate(endDate, 'endDate');
  return endDate >= today;
}
