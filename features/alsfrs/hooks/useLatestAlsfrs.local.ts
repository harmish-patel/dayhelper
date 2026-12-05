import {
  ASSESSMENT_TABLES,
  getFunctionalAssessments,
} from '../../../localdb/alsfrs';
import { useLiveQuery } from '../../../localdb/live';
import type { LatestAlsfrsQuery } from '../../../gql/graphql';
import type { LatestAssessment } from '../AlsfrsCheckinSheet';

// The newest ALSFRS-R entry and the whole history (oldest first), read from the phone's database
// with the connected hook's return shape. The live query re-runs after every write to the table,
// so it is always fresh. `loading` holds the sheet back until the answer is in.
export function useLatestAlsfrs(skip = false) {
  const { data, loading } = useLiveQuery(
    'latestAlsfrs',
    ASSESSMENT_TABLES,
    async (db) => {
      const all = await getFunctionalAssessments(db);
      return all.map(
        ({
          id,
          assessmentDate,
          bulbar,
          fineMotor,
          grossMotor,
          respiratory,
          weightLbs,
        }) => ({
          id,
          assessmentDate,
          bulbar,
          fineMotor,
          grossMotor,
          respiratory,
          weightLbs,
        }),
      );
    },
    { skip },
  );
  const history: LatestAlsfrsQuery['functionalAssessments'] = data ?? [];
  const latest: LatestAssessment | null = history[history.length - 1] ?? null;
  return { latest, history, loading };
}
