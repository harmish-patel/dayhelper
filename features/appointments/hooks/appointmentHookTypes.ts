// What both halves of the appointment hooks share (the Apollo ones, *.connected.ts, and the
// SQLite ones, *.local.ts), so neither half imports the other and the screens import from one
// place.
import type { VisitOutcome } from '../../../shared/types';

export const VISIT_SAVE_ERROR = 'Could not save this visit. Try again.';

// The longest visit summary the data layer takes. Mirrors VISIT_SUMMARY_MAX_LENGTH in
// @alsli-lite/shared (the screens do not import it); the shared rule checks it anyway.
export const VISIT_SUMMARY_MAX_LENGTH = 2000;

export type LogVisitOutcomeArgs = {
  occurrenceId: string;
  // Replaces the visit's outcome; null means none.
  outcome: VisitOutcome | null;
  // Replaces the visit's summary as typed; blank means none. The caller sends the value it is not
  // changing, because both fields are replaced.
  visitSummary: string | null;
};

// Where the save came from. The Journal's own day is already on screen, so it is read again in
// place; from the Appointments tab, the Journal days read earlier are dropped from the cache (each
// is read again when opened), because their "<n>/<n> logged" would be stale.
export type LogVisitOutcomeFrom = 'journal' | 'appointments';

export const PREP_NOTES_SAVE_ERROR =
  'Could not save these prep notes. Try again.';

// The longest prep note the data layer takes (the editor caps typing at it). The screens do not
// import the shared rule; it is checked anyway.
export const PREP_NOTES_MAX_LENGTH = 2000;

// What a visit shows as its prep note: its own, or the appointment's default notes until it has
// its own. Kept here so the Journal and the Appointments tab cannot disagree.
export function shownPrepNotes(visit: {
  prepNotes?: string | null;
  appointment: { notes?: string | null };
}): string | null {
  const own = visit.prepNotes?.trim() ? visit.prepNotes : null;
  if (own) return own;
  return visit.appointment.notes?.trim() ? visit.appointment.notes : null;
}
