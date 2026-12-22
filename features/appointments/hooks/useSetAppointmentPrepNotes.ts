import { useCallback, useState } from 'react';

import {
  APPOINTMENT_TABLES,
  setAppointmentPrepNotes,
} from '../../../localdb/appointments';
import { useLocalDb } from '../../../localdb/LocalDbProvider';

// Saves the prep note of one visit (any day, past or future). A blank text clears the visit's own
// note, so the appointment's default notes show again. Resolves to true once saved, false on any
// failure; the caller keeps its editor open and shows PREP_NOTES_SAVE_ERROR. Never changes whether
// the visit counts as logged.
export function useSetAppointmentPrepNotes() {
  const { store } = useLocalDb();
  const [saving, setSaving] = useState(false);

  const setPrepNotes = useCallback(
    async (occurrenceId: string, text: string): Promise<boolean> => {
      if (!store) return false;
      setSaving(true);
      try {
        await store.write(APPOINTMENT_TABLES, (db) =>
          setAppointmentPrepNotes(db, occurrenceId, text),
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

  return { setPrepNotes, saving };
}
