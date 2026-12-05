import { useQuery } from '@apollo/client/react';

import { PHYSICIAN_QUERY } from './addMedication';

// The name of the profile's physician, '' until it has loaded (or if there is none).
// `skip` holds the request back while the sheet is closed.
export function usePhysicianName(skip = false): string {
  const { data } = useQuery(PHYSICIAN_QUERY, { skip });
  return data?.myPatient?.physicianName ?? '';
}
