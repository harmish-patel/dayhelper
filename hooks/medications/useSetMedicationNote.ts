import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
// The note rule only (not the package index, which pulls in Node-only code).
import { normalizeMedicationNote } from '@alsli-lite/shared/dist/medication/dayNote';

import { toISODateString } from '../../utils/date';
import { SET_MEDICATION_NOTE_MUTATION } from './setMedicationNote';

export const MEDICATION_NOTE_SAVE_ERROR =
  'Could not save this note. Try again.';

export type SetMedicationNoteArgs = {
  medicationId: string;
  // The day the note belongs to, "YYYY-MM-DD".
  date: string;
  // The note as typed. Blank clears it.
  note: string;
};

// Saves the dose or tolerance note of one medication on one day (today or a past day), cleaned by
// the shared rule. Supplies `today` from the phone's local date on every call. Resolves to true
// once saved (a blank note counts: it clears), false when it failed; the caller keeps its editor
// open and shows MEDICATION_NOTE_SAVE_ERROR. No optimistic result: the editor only closes on a
// saved note.
export function useSetMedicationNote() {
  const [mutate] = useMutation(SET_MEDICATION_NOTE_MUTATION);

  const setMedicationNote = useCallback(
    async ({
      medicationId,
      date,
      note,
    }: SetMedicationNoteArgs): Promise<boolean> => {
      try {
        await mutate({
          variables: {
            medicationId,
            date,
            today: toISODateString(new Date()),
            note: normalizeMedicationNote(note),
          },
        });
        return true;
      } catch {
        return false;
      }
    },
    [mutate],
  );

  return { setMedicationNote };
}
