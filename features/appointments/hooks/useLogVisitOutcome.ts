import { useCallback, useState } from 'react';

import {
  APPOINTMENT_TABLES,
  logAppointmentOutcome,
} from '../../../localdb/appointments';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import type {
  LogVisitOutcomeArgs,
  LogVisitOutcomeFrom,
} from './appointmentHookTypes';

// Logs the outcome and summary of one visit (today or any past day; a later day is refused by the
// data layer with the shared rule's message). Resolves to true once the visit is saved and every
// live query on screen has been read again (the lists, the banner count), false when the save
// failed for any reason: the caller keeps what the user entered and shows VISIT_SAVE_ERROR. Saving
// the same values twice is harmless. `from` only matters to the connected app's cache (the
// Journal's days); here every reader re-runs after the write.
export function useLogVisitOutcome() {
  const { store } = useLocalDb();
  const [saving, setSaving] = useState(false);

  const logVisitOutcome = useCallback(
    async (
      { occurrenceId, outcome, visitSummary }: LogVisitOutcomeArgs,
      from: LogVisitOutcomeFrom,
    ): Promise<boolean> => {
      if (!store) return false;
      setSaving(true);
      try {
        await store.write(APPOINTMENT_TABLES, (db) =>
          logAppointmentOutcome(db, occurrenceId, outcome, visitSummary),
        );
        return true;
      } catch {
        return false;
      } finally {
        setSaving(false);
      }
    },
    [store],
  );

  return { logVisitOutcome, saving };
}
