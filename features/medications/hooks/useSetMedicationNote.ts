import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
// The note rule only (not the package index, which pulls in Node-only code).
import { normalizeMedicationNote } from '@alsli-lite/shared/dist/medication/dayNote';

import { toISODateString } from '../../../shared/utils/date';
import { SET_MEDICATION_NOTE_MUTATION } from './setMedicationNote';

export const MEDICATION_NOTE_SAVE_ERROR =
  'Could not save this note. Try again.';
// The server refused the note (unknown medication, a day after today): retrying will not help.
export const MEDICATION_NOTE_REFUSED_ERROR = 'This note could not be saved.';

export type SetMedicationNoteResult = 'saved' | 'failed' | 'refused';

export type SetMedicationNoteArgs = {
  medicationId: string;
  // The day the note belongs to, "YYYY-MM-DD".
  date: string;
  // The note as typed. Blank clears it.
  note: string;
};

// Saves the dose or tolerance note of one medication on one day (today or a past day), cleaned by
// the shared rule. Supplies `today` from the phone's local date on every call. Resolves to 'saved'
// (a blank note counts: it clears), 'failed' (network or other, try again: MEDICATION_NOTE_SAVE_ERROR)
// or 'refused' (the server said no: MEDICATION_NOTE_REFUSED_ERROR); the caller keeps its editor
// open on both failures. No optimistic result: the editor only closes on a
// saved note.
export function useSetMedicationNote() {
  const [mutate] = useMutation(SET_MEDICATION_NOTE_MUTATION);

  const setMedicationNote = useCallback(
    async ({
      medicationId,
      date,
      note,
    }: SetMedicationNoteArgs): Promise<SetMedicationNoteResult> => {
      try {
        await mutate({
          variables: {
            medicationId,
            date,
            today: toISODateString(new Date()),
            note: normalizeMedicationNote(note),
          },
        });
        return 'saved';
      } catch (err) {
        return CombinedGraphQLErrors.is(err) ? 'refused' : 'failed';
      }
    },
    [mutate],
  );

  return { setMedicationNote };
}
