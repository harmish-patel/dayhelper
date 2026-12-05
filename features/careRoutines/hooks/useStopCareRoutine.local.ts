import { assertPlausibleToday } from '@alsli-lite/shared/dist/date/today';

import { currentDate } from '../../../localdb/clock';
import {
  CARE_ROUTINE_TABLES,
  deleteCareRoutine,
  endCareRoutine,
} from '../../../localdb/careRoutines';
import { LocalDataError } from '../../../localdb/errors';
import { useSingleFlightWrite } from '../../../localdb/useSingleFlightWrite';

// Stops a routine: `endCareRoutine` ("End routine", for one with past sessions) or
// `deleteCareRoutine` ("Remove", for one without). `today` is the date the sheet was
// opened on (fixed by the caller, as in the connected twin): End sets the end date from it. Throws only if the write
// fails or is refused; an unknown id (NOT_FOUND, or `false` from the delete) counts as already
// gone. A second call while one runs shares its result.
export function useStopCareRoutine(today: string) {
  const { run, busy } = useSingleFlightWrite(CARE_ROUTINE_TABLES);

  function stopCareRoutine(id: string, removing: boolean): Promise<void> {
    return run(async (db) => {
      assertPlausibleToday(today, currentDate());
      try {
        if (removing) await deleteCareRoutine(db, id);
        else await endCareRoutine(db, id, today);
      } catch (error) {
        if (!(error instanceof LocalDataError && error.code === 'NOT_FOUND')) {
          throw error;
        }
      }
    });
  }

  return { stopCareRoutine, stopping: busy };
}
