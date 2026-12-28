import type { MedicationInput } from '../../../shared/types';
import {
  MEDICATION_TABLES,
  createMedication as createMedicationRow,
} from '../../../localdb/medications';
import { useSingleFlightWrite } from '../../../localdb/useSingleFlightWrite';

// Adds a prescription starting on `input.startDate` (today, later, or in the past: the data layer
// plans its doses from the phone's own date). The lists are read again before the promise
// resolves. Throws if the save fails or is refused (a LocalDataError with the rule's message). A
// second call while one is running shares its result and writes nothing.
export function useCreateMedication(today?: string) {
  const { run, busy } = useSingleFlightWrite(MEDICATION_TABLES);

  function createMedication(input: MedicationInput): Promise<void> {
    return run((db) => createMedicationRow(db, input, today));
  }

  return { createMedication, saving: busy };
}
