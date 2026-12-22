import { useCallback } from 'react';
import Toast from 'react-native-toast-message';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { MEDICATION_TABLES, setDoseTaken } from '../../../localdb/medications';
import { reportError } from '../../../shared/utils/reportError';
import { DOSE_SAVE_ERROR, type SetDoseTakenArgs } from './medicationHookTypes';

// Marks one dose row taken or not taken, for today or a past day. The write resolves after the
// live queries it touched have re-run, so there is no optimistic result: a local write commits in
// milliseconds. A refusal (a dose after today) or a failure shows a toast. Resolves to true when
// saved, false when it failed.
export function useSetDoseTaken() {
  const { store } = useLocalDb();

  const setDoseTakenFor = useCallback(
    async ({ dose, taken }: SetDoseTakenArgs): Promise<boolean> => {
      try {
        if (!store) throw new Error('The data is not ready.');
        await store.write(MEDICATION_TABLES, (db) =>
          setDoseTaken(db, dose.id, taken),
        );
        return true;
      } catch (error) {
        reportError(error, 'save a dose');
        Toast.show({ type: 'error', text1: DOSE_SAVE_ERROR });
        return false;
      }
    },
    [store],
  );

  return { setDoseTaken: setDoseTakenFor };
}
