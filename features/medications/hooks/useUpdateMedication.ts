import type { MedicationInput } from '../../../shared/types';
import {
  MEDICATION_TABLES,
  updateMedication as updateMedicationRow,
} from '../../../localdb/medications';
import { useSingleFlightWrite } from '../../../localdb/useSingleFlightWrite';

// Saves the edit sheet: the full snapshot of medication `id`. The data layer changes dose rows
// from today on (and renames show on every day). Throws if the save fails or is refused. A second
// call while one is running shares its result and writes nothing.
export function useUpdateMedication(today?: string) {
  const { run, busy } = useSingleFlightWrite(MEDICATION_TABLES);

  function updateMedication(id: string, input: MedicationInput): Promise<void> {
    return run((db) => updateMedicationRow(db, id, input, today));
  }

  return { updateMedication, saving: busy };
}
