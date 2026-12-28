import { useState } from 'react';

import {
  CARE_ROUTINE_TABLES,
  getCareRoutines,
  getCareRoutinesForDate,
  summarizeSessions,
} from '../../../localdb/careRoutines';
import { useLiveQuery } from '../../../localdb/live';
import { useToday } from '../../../localdb/useToday';

// What the Tasks tab shows: the active routines in shared's order, each with whether it has a
// session today, and the banner's "<logged>/<scheduled>" for today, read from the phone's database. The two reads (the banner's count comes from the sessions already read) run one after the other in one call on
// the one connection, so the list and the count cannot disagree. `today` is the phone's local date
// and follows midnight by itself, so a screen left open reads the new day. `skip` holds the
// reads back.
export function useCareRoutines(skip: boolean) {
  const today = useToday();
  const { data, loading, error, refetch } = useLiveQuery(
    ['careRoutines', today],
    CARE_ROUTINE_TABLES,
    async (db) => {
      const routines = await getCareRoutines(db, today);
      const sessions = await getCareRoutinesForDate(db, today);
      return {
        routines,
        sessions,
        summary: summarizeSessions(today, sessions),
      };
    },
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
