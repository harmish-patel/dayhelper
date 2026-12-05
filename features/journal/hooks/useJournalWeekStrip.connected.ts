import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';

import { GET_CALENDAR_STRIP } from './journalQueries';

// The week strip's three reads for `from`..`to`, "YYYY-MM-DD": the reflections (one feeling per
// day), and the dates that have a visit or a care routine. One operation, so one error.
export function useJournalWeekStrip(from: string, to: string, skip: boolean) {
  const { data, error, refetch } = useQuery(GET_CALENDAR_STRIP, {
    variables: { from, to },
    skip,
  });
  const visitDates = useMemo(
    () => new Set((data?.stripVisits ?? []).map((visit) => visit.date)),
    [data],
  );
  const routineDates = useMemo(
    () => new Set((data?.stripRoutines ?? []).map((routine) => routine.date)),
    [data],
  );
  return {
    entries: data?.calendarStrip ?? [],
    visitDates,
    routineDates,
    // False while loading and after an error: the strip then shows no dots at all.
    loaded: data !== undefined,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
