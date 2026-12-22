import { assertPlausibleToday } from '@alsli-lite/shared/dist/date/today';
import { useRef } from 'react';

import type { CareRoutineInput } from '../../../shared/types';
import { currentDate } from '../../../localdb/clock';
import {
  CARE_ROUTINE_TABLES,
  updateCareRoutine as updateCareRoutineRow,
} from '../../../localdb/careRoutines';
import { LocalDataError } from '../../../localdb/errors';
import { useSingleFlightWrite } from '../../../localdb/useSingleFlightWrite';

// Saves the edit sheet: the full snapshot of routine `id`. The data layer changes sessions from
// `today` on (a new title shows on every day): the date the sheet was opened on, fixed by the
// caller as in the connected twin, so the saved plan is the one the preview line promised. The lists are read again before the promise resolves. Throws if
// the save fails or is refused (a LocalDataError with the rule's message); a routine that is
// already gone (NOT_FOUND) counts as done. A second call while one is running shares its result
// and writes nothing, and so does a call with the same snapshot after it was saved: R-L33.
export function useUpdateCareRoutine(today: string) {
  const { run, busy } = useSingleFlightWrite(CARE_ROUTINE_TABLES);
  const saved = useRef<string | null>(null);
  const writing = useRef<Promise<void> | null>(null);

  function updateCareRoutine(
    id: string,
    input: CareRoutineInput,
  ): Promise<void> {
    const key = JSON.stringify([id, input]);
    if (saved.current === key) return Promise.resolve();
    // A call joining the write in flight shares it; only the call that started it records it.
    if (writing.current) return writing.current;
    const started = run(async (db) => {
      assertPlausibleToday(today, currentDate());
      try {
        await updateCareRoutineRow(db, id, input, today);
      } catch (error) {
        if (!(error instanceof LocalDataError && error.code === 'NOT_FOUND')) {
          throw error;
        }
      }
    })
      .then(() => {
        saved.current = key;
      })
      .finally(() => {
        writing.current = null;
      });
    writing.current = started;
    return started;
  }

  return { updateCareRoutine, saving: busy };
}
