import { useCallback, useRef, useState } from 'react';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import type { TableName } from '../../../localdb/store';
import type { LocalDb } from '../../../localdb/sqlite';

// The shape of the medication sheet's writes (create, edit, stop): one write at a time. A second
// call while one runs shares its result and writes nothing (R-L33: a double tap on Save is saved
// once). `busy` follows the write for the sheet's disabled buttons. The write resolves after the
// live queries it touched have re-run, so the caller can close the sheet and find the change.
export function useSingleFlightWrite(tables: readonly TableName[]) {
  const { store } = useLocalDb();
  const inFlight = useRef<Promise<void> | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    (fn: (db: LocalDb) => Promise<unknown>): Promise<void> => {
      if (inFlight.current) return inFlight.current;
      if (!store) return Promise.reject(new Error('The data is not ready.'));
      setBusy(true);
      const running = store
        .write(tables, fn)
        .then(() => undefined)
        .finally(() => {
          inFlight.current = null;
          setBusy(false);
        });
      inFlight.current = running;
      return running;
    },
    [store, tables],
  );

  return { run, busy };
}
