import { useRef } from 'react';

import type { CareRoutineInput } from '../../../gql/graphql';
import {
  CARE_ROUTINE_TABLES,
  updateCareRoutine as updateCareRoutineRow,
} from '../../../localdb/careRoutines';
import { LocalDataError } from '../../../localdb/errors';
import { useSingleFlightWrite } from '../../../localdb/useSingleFlightWrite';

// Saves the edit sheet: the full snapshot of routine `id`. The data layer changes sessions from
// the phone's own date on (a new title shows on every day), so `today` (fixed by the caller, as in
// the connected twin) is not sent. The lists are read again before the promise resolves. Throws if
// the save fails or is refused (a LocalDataError with the rule's message); a routine that is
// already gone (NOT_FOUND) counts as done. A second call while one is running shares its result
// and writes nothing, and so does a call with the same snapshot after it was saved: R-L33.
export function useUpdateCareRoutine(today: string) {
  void today;
  const { run, busy } = useSingleFlightWrite(CARE_ROUTINE_TABLES);
  const saved = useRef<string | null>(null);

  async function updateCareRoutine(
    id: string,
    input: CareRoutineInput,
  ): Promise<void> {
    const key = JSON.stringify([id, input]);
    if (saved.current === key) return;
    await run(async (db) => {
      try {
        await updateCareRoutineRow(db, id, input);
      } catch (error) {
        if (!(error instanceof LocalDataError && error.code === 'NOT_FOUND')) {
          throw error;
        }
      }
    });
    saved.current = key;
  }

  return { updateCareRoutine, saving: busy };
}
