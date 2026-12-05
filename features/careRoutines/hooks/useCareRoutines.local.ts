import { useState } from 'react';

import { localToday } from '../../../localdb/clock';
import {
  CARE_ROUTINE_TABLES,
  getCareRoutineDaySummary,
  getCareRoutines,
  getCareRoutinesForDate,
} from '../../../localdb/careRoutines';
import { useLiveQuery } from '../../../localdb/live';

// What the Tasks tab shows: the active routines in shared's order, each with whether it has a
// session today, and the banner's "<logged>/<scheduled>" for today, read from the phone's database
// with the connected hook's return shape. The three reads run one after the other in one call on
// the one connection, so the list and the count cannot disagree. `today` is the phone's local date
// on every render, so a screen left open past midnight asks for the new day. `skip` holds the
// reads back, as in Apollo.
export function useCareRoutines(skip: boolean) {
  const today = localToday();
  const { data, loading, error, refetch } = useLiveQuery(
    ['careRoutines', today],
    CARE_ROUTINE_TABLES,
    async (db) => ({
      routines: await getCareRoutines(db, today),
      sessions: await getCareRoutinesForDate(db, today),
      summary: await getCareRoutineDaySummary(db, today),
    }),
    { skip },
  );

  // Keep the last list on screen while a new day loads.
  const [last, setLast] = useState(data);
  if (data && data !== last) setLast(data);
  const shown = data ?? last;
  const todayIds = new Set(
    shown?.sessions.map((session) => session.routine.id),
  );

  return {
    routines: (shown?.routines ?? []).map((routine) => ({
      ...routine,
      scheduledToday: todayIds.has(routine.id),
    })),
    loggedToday: shown?.summary.logged ?? 0,
    scheduledToday: shown?.summary.scheduled ?? 0,
    loading: loading && !shown,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
