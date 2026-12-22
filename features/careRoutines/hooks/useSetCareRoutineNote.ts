import { useCallback } from 'react';

import {
  CARE_ROUTINE_TABLES,
  setCareRoutineNote as setCareRoutineNoteRow,
} from '../../../localdb/careRoutines';
import { LocalDataError } from '../../../localdb/errors';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import type {
  SetCareRoutineNoteArgs,
  SetCareRoutineNoteResult,
} from './careRoutineHookTypes';

// Saves the note of one care routine session (today or a past day); the data layer cleans it with
// the shared rule. Resolves to 'saved' (a blank note counts: it clears), 'failed' (anything else,
// try again) or 'refused' (the data layer said BAD_USER_INPUT or NOT_FOUND: retrying will not
// help); the caller keeps its editor open on both failures. No optimistic result: the editor only
// closes on a saved note.
export function useSetCareRoutineNote() {
  const { store } = useLocalDb();

  const setCareRoutineNote = useCallback(
    async ({
      sessionId,
      note,
    }: SetCareRoutineNoteArgs): Promise<SetCareRoutineNoteResult> => {
      try {
        if (!store) return 'failed';
        await store.write(CARE_ROUTINE_TABLES, (db) =>
          setCareRoutineNoteRow(db, sessionId, note),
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

  return { setCareRoutineNote };
}
