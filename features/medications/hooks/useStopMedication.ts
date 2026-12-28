import {
  MEDICATION_TABLES,
  deleteMedication,
  endMedication,
} from '../../../localdb/medications';
import { useSingleFlightWrite } from '../../../localdb/useSingleFlightWrite';
import { LocalDataError } from '../../../localdb/errors';

// Stops a medication: `endMedication` ("Discontinue", for one with past days) or
// `deleteMedication` ("Remove", for one without). Throws only if the write fails or is refused; an
// unknown id (NOT_FOUND, or `false` from the delete) counts as already gone. A second call while
// one runs shares its result.
export function useStopMedication(today?: string) {
  const { run, busy } = useSingleFlightWrite(MEDICATION_TABLES);

  function stopMedication(id: string, removing: boolean): Promise<void> {
    return run(async (db) => {
      try {
        if (removing) await deleteMedication(db, id, today);
        else await endMedication(db, id, today);
      } catch (error) {
        if (!(error instanceof LocalDataError && error.code === 'NOT_FOUND')) {
          throw error;
        }
      }
    });
  }

  return { stopMedication, stopping: busy };
}
