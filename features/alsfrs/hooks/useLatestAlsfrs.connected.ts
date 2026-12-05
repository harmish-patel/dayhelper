import { useQuery } from '@apollo/client/react';

import type { LatestAssessment } from '../AlsfrsCheckinSheet';
import { LATEST_ALSFRS_QUERY } from './alsfrsOperations';

// The newest ALSFRS-R entry, read from the server on every call so a sheet opened from another tab
// starts from the real latest scores. `loading` holds the sheet back until the answer is in; a
// failed read leaves `latest` null and the sheet starts from zeros.
export function useLatestAlsfrs(skip = false) {
  const { data, loading } = useQuery(LATEST_ALSFRS_QUERY, {
    skip,
    fetchPolicy: 'network-only',
  });
  const list = data?.functionalAssessments ?? [];
  const latest: LatestAssessment | null = list[list.length - 1] ?? null;
  return { latest, history: list, loading };
}
