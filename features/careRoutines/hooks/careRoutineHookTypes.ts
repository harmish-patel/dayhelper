// What both halves of the care routine hooks share (the Apollo ones, *.connected.ts, and the
// SQLite ones, *.local.ts), so neither half imports the other and the screens import from one
// place.
import type { CareRoutineCategory } from '../../../shared/types';

export const CARE_ROUTINE_SAVE_ERROR =
  'Could not save this routine. Try again.';

// The session as the Journal card holds it, apart from the field the tick changes (`done`).
export type CareSessionRow = {
  id: string;
  // The day the session belongs to, "YYYY-MM-DD".
  date: string;
  timeOfDay: string;
  durationMinutes?: number | null;
  note?: string | null;
  routine: { id: string; title: string; category: CareRoutineCategory };
};

export type SetCareRoutineDoneArgs = { session: CareSessionRow; done: boolean };

export const CARE_ROUTINE_NOTE_SAVE_ERROR = CARE_ROUTINE_SAVE_ERROR;
// The server or data layer refused the note (unknown session, a day after today): retrying will
// not help.
export const CARE_ROUTINE_NOTE_REFUSED_ERROR = 'This note could not be saved.';

export type SetCareRoutineNoteResult = 'saved' | 'failed' | 'refused';

export type SetCareRoutineNoteArgs = {
  sessionId: string;
  // The note as typed. Blank clears it.
  note: string;
};
