import { useQuery } from '@apollo/client/react';

import { PHYSICIAN_QUERY } from './addMedication';

// The name of the profile's physician, '' until it has loaded (or if there is none).
export function usePhysicianName(): string {
  const { data } = useQuery(PHYSICIAN_QUERY);
  return data?.myPatient?.physicianName ?? '';
}
