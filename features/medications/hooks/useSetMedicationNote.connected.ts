import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
// The note rule only (not the package index, which pulls in Node-only code).
import { normalizeMedicationNote } from '@alsli-lite/shared/dist/medication/dayNote';

import { toISODateString } from '../../../shared/utils/date';
import { SET_MEDICATION_NOTE_MUTATION } from './setMedicationNote';
import type {
  SetMedicationNoteArgs,
  SetMedicationNoteResult,
} from './medicationHookTypes';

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
