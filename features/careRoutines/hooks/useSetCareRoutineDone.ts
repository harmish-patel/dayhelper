import { useCallback } from 'react';
import Toast from 'react-native-toast-message';

import {
  CARE_ROUTINE_TABLES,
  setCareRoutineDone as setCareRoutineDoneRow,
} from '../../../localdb/careRoutines';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { reportError } from '../../../shared/utils/reportError';
import {
  CARE_ROUTINE_SAVE_ERROR,
  type SetCareRoutineDoneArgs,
} from './careRoutineHookTypes';

// Ticks or unticks one care routine session, for today or a past day. The write resolves after
// the live queries it touched have re-run (the Tasks tab's "logged today" count included), so
// there is no optimistic result: a local write commits in milliseconds. A refusal (a session after
// today) or a failure shows a toast. Resolves to true when saved, false when it failed.
export function useSetCareRoutineDone() {
  const { store } = useLocalDb();

  const setCareRoutineDone = useCallback(
    async ({ session, done }: SetCareRoutineDoneArgs): Promise<boolean> => {
      try {
        if (!store) throw new Error('The data is not ready.');
        await store.write(CARE_ROUTINE_TABLES, (db) =>
          setCareRoutineDoneRow(db, session.id, done),
        );
        return true;
      } catch (error) {
        reportError(error, 'save a care routine session');
        Toast.show({ type: 'error', text1: CARE_ROUTINE_SAVE_ERROR });
        return false;
      }
    },
    [store],
  );

  return { setCareRoutineDone };
}
