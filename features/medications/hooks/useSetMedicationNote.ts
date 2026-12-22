import { useCallback } from 'react';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import {
  MEDICATION_TABLES,
  setMedicationNote as setMedicationNoteRow,
} from '../../../localdb/medications';
import { LocalDataError } from '../../../localdb/errors';
import type {
  SetMedicationNoteArgs,
  SetMedicationNoteResult,
} from './medicationHookTypes';

// Saves the dose or tolerance note of one medication on one day (today or a past day); the data
// layer cleans it with the shared rule. Resolves to 'saved' (a blank note counts: it clears),
// 'failed' (anything else, try again: MEDICATION_NOTE_SAVE_ERROR) or 'refused' (the data layer
// said no: MEDICATION_NOTE_REFUSED_ERROR); the caller keeps its editor open on both failures.
export function useSetMedicationNote() {
  const { store } = useLocalDb();

  const setMedicationNote = useCallback(
    async ({
      medicationId,
      date,
      note,
    }: SetMedicationNoteArgs): Promise<SetMedicationNoteResult> => {
      try {
        if (!store) return 'failed';
        await store.write(MEDICATION_TABLES, (db) =>
          setMedicationNoteRow(db, medicationId, date, note),
        );
        return 'saved';
      } catch (error) {
        return error instanceof LocalDataError &&
          (error.code === 'BAD_USER_INPUT' || error.code === 'NOT_FOUND')
          ? 'refused'
          : 'failed';
      }
    },
    [store],
  );

  return { setMedicationNote };
}
