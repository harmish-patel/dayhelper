import type { MedicationListData } from '../../../shared/types';
import { useLiveQuery } from '../../../localdb/live';
import {
  MEDICATION_TABLES,
  getMedications,
} from '../../../localdb/medications';

// The prescriptions active on `today`, started earliest first, read from the phone's database. `skip` holds the read back.
export function useMedications(today: string, skip: boolean) {
  const { data, loading, error, refetch } = useLiveQuery(
    ['medications', today],
    MEDICATION_TABLES,
    (db) => getMedications(db, today),
    { skip },
  );
  return {
    medications: (data ?? []) as MedicationListData['medications'],
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
