import { useCallback, useRef, useState } from 'react';

import type { DeleteOutcome } from '../../../localdb/deleteData';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { usePrefs } from '../../../shared/store/prefStore';
import { reportError } from '../../../shared/utils/reportError';

// 'deleted': the new empty database is open (the app is at first launch; a leftover old copy, if
// any, is removed at the next launch). 'incomplete': a required step failed after the point of no
// return; the app shows its data problem screen and "Try again" finishes the delete. 'failed':
// nothing was changed.
// 'not-ready': the delete did not start (the data is not open, or the call threw); nothing is known
// about the phone's files, so no claim is made about them.
export type DeleteResult = DeleteOutcome | 'not-ready';

// "Delete all my data": one delete at a time (a call while one runs returns that one's result).
export function useDeleteAllMyData() {
  const { deleteAllData } = useLocalDb();
  const running = useRef<Promise<DeleteResult> | null>(null);
  const [deleting, setDeleting] = useState(false);

  const deleteAll = useCallback((): Promise<DeleteResult> => {
    if (running.current) return running.current;
    setDeleting(true);
    // The remembered tab goes with the data, so the next first launch ends on the Journal. Cleared
    // before the delete, so one that is finished by "Try again" or at the next launch clears it
    // too, and put back when nothing was deleted.
    const { lastTab, setLastTab } = usePrefs.getState();
    setLastTab('Journal');
    const run = deleteAllData()
      .catch((error): DeleteResult => {
        reportError(error, 'delete all my data');
        return 'not-ready';
      })
      .then((result) => {
        if (result === 'failed' || result === 'not-ready') setLastTab(lastTab);
        return result;
      })
      .finally(() => {
        running.current = null;
        setDeleting(false);
      });
    running.current = run;
    return run;
  }, [deleteAllData]);

  return { deleteAll, deleting };
}
