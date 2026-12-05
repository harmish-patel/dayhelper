import { useQuery } from '@apollo/client/react';

import { toISODateString } from '../../../shared/utils/date';
import { CARE_ROUTINES_QUERY } from './careRoutineQueries';

// What the Tasks tab shows: the active routines in the server's order, each with whether it has a
// session today, and the banner's "<logged>/<scheduled>" for today. `today` is the phone's local
// date on every render, so a screen left open past midnight asks for the new day. `skip` holds the
// read back until the session is ready.
export function useCareRoutines(skip: boolean) {
  const today = toISODateString(new Date());
  const query = useQuery(CARE_ROUTINES_QUERY, { variables: { today }, skip });

  // Keep the last list on screen while a new day loads.
  const data = query.data ?? query.previousData;
  const todayIds = new Set(
    data?.careRoutinesForDate.map((session) => session.routine.id),
  );

  return {
    routines: (data?.careRoutines ?? []).map((routine) => ({
      ...routine,
      scheduledToday: todayIds.has(routine.id),
    })),
    loggedToday: data?.careRoutineDaySummary.logged ?? 0,
    scheduledToday: data?.careRoutineDaySummary.scheduled ?? 0,
    loading: query.loading && !data,
    error: query.error,
    refetch: async () => {
      await query.refetch();
    },
  };
}
