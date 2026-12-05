import { useLiveQuery } from '../../../localdb/live';
import { PATIENT_TABLES, getPatient } from '../../../localdb/profile';

// The name of the profile's physician, '' until it has loaded (or if there is none).
// `skip` holds the read back while the sheet is closed.
export function usePhysicianName(skip = false): string {
  const { data } = useLiveQuery(
    'physicianName',
    PATIENT_TABLES,
    async (db) => (await getPatient(db))?.physicianName ?? '',
    { skip },
  );
  return data ?? '';
}
