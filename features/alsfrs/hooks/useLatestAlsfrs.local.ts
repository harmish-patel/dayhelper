import type { LatestAlsfrsQuery } from '../../../gql/graphql';
import type { LatestAssessment } from '../AlsfrsCheckinSheet';

// Placeholder until "Local: ALSFRS-R" reads the entries from the phone's database: the visit
// check-in sheet (opened from the Appointments tab) is shared and mounts this hook, so it must
// exist in the local app. No entry is read, so the sheet starts from zeros.
export function useLatestAlsfrs(skip = false) {
  const latest = null as LatestAssessment | null;
  const history: LatestAlsfrsQuery['functionalAssessments'] = [];
  return { latest, history, loading: false };
}
