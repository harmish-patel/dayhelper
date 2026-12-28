import { useState } from 'react';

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
  // Keep the last list on screen while a new day loads: a loading view would close an open sheet.
  const [last, setLast] = useState(data);
  if (data && data !== last) setLast(data);
  const shown = data ?? last;

  return {
    medications: (shown ?? []) as MedicationListData['medications'],
    loading: loading && !shown,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
