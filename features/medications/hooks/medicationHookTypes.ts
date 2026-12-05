// What both halves of the dose and note hooks share (the Apollo ones, *.connected.ts, and the
// SQLite ones, *.local.ts), so neither half imports the other and the screens import from one
// place.

export const DOSE_SAVE_ERROR = 'Could not save this dose. Try again.';

// The dose row as the screens hold it: the fields the mutation selects, apart from the ones it
// changes (`taken`, `takenAt`).
export type DoseRow = {
  id: string;
  // The day the dose belongs to, "YYYY-MM-DD".
  date: string;
  timeOfDay: string;
  // The dose that applied that day, copied onto the row ("5 mg" three weeks ago).
  dosage: string;
};

export type SetDoseTakenArgs = { dose: DoseRow; taken: boolean };

export const MEDICATION_NOTE_SAVE_ERROR =
  'Could not save this note. Try again.';
// The data layer or server refused the note (unknown medication, a day after today): retrying
// will not help.
export const MEDICATION_NOTE_REFUSED_ERROR = 'This note could not be saved.';

export type SetMedicationNoteResult = 'saved' | 'failed' | 'refused';

export type SetMedicationNoteArgs = {
  medicationId: string;
  // The day the note belongs to, "YYYY-MM-DD".
  date: string;
  // The note as typed. Blank clears it.
  note: string;
};
