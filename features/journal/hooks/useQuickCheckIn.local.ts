import { useCallback } from 'react';
import type { QuickCheckInPresetId } from '@alsli-lite/shared/dist/journal/quickCheckIn';

import { JOURNAL_TABLES, quickCheckIn } from '../../../localdb/journal';
import { useLocalDb } from '../../../localdb/LocalDbProvider';

// The one-tap check-in on a day: `applyPreset(date, presetId)` reads the day's entry, applies the
// shared preset rule and saves the whole merged entry in one transaction of the data layer, so
// what the user wrote is never overwritten with a stale copy. Resolves to true once saved and the
// strip and day view have re-run, false when it failed. No toast on success, as in the connected
// app.
export function useQuickCheckIn() {
  const { store } = useLocalDb();

  const applyPreset = useCallback(
    async (date: string, presetId: QuickCheckInPresetId): Promise<boolean> => {
      try {
        if (!store) return false;
        await store.write(JOURNAL_TABLES, (db) =>
          quickCheckIn(db, date, presetId),
        );
        return true;
      } catch {
        return false;
      }
    },
    [store],
  );

  return { applyPreset };
}
