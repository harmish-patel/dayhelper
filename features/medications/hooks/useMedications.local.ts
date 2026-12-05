import type { MedicationsTab_ListQuery } from '../../../gql/graphql';
import { useLiveQuery } from '../../../localdb/live';
import {
  MEDICATION_TABLES,
  getMedications,
} from '../../../localdb/medications';

// The prescriptions active on `today`, started earliest first, read from the phone's database
// with the connected hook's return shape. `skip` holds the read back, as in Apollo.
export function useMedications(today: string, skip: boolean) {
  const { data, loading, error, refetch } = useLiveQuery(
    ['medications', today],
    MEDICATION_TABLES,
    (db) => getMedications(db, today),
    { skip },
  );
  return {
    medications: (data ?? []) as MedicationsTab_ListQuery['medications'],
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
