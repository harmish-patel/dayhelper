import { useMemo } from 'react';

import type { JournalScreen_CalendarStripQuery } from '../../../gql/graphql';
import { getAppointmentOccurrencesInRange } from '../../../localdb/appointments';
import { getCareRoutineOccurrencesInRange } from '../../../localdb/careRoutines';
import { getJournalEntriesInRange } from '../../../localdb/journal';
import { useLiveQuery } from '../../../localdb/live';

// The week strip's three reads for `from`..`to`, "YYYY-MM-DD", from the phone's database with the
// connected hook's return shape: the reflections (one feeling per day), and the dates that have a
// visit or a care routine. The three reads run one after the other in one call, so one error. The
// range reads top up the rows they need but declare no table change, so this query never re-runs
// itself. `skip` holds the reads back, as in Apollo.
export function useJournalWeekStrip(from: string, to: string, skip: boolean) {
  const { data, error, refetch } = useLiveQuery(
    ['journalStrip', from, to],
    [
      'journal_entries',
      'appointments',
      'appointment_occurrences',
      'care_routines',
      'care_routine_occurrences',
    ],
    async (db) => ({
      entries: await getJournalEntriesInRange(db, from, to),
      visits: await getAppointmentOccurrencesInRange(db, from, to),
      routines: await getCareRoutineOccurrencesInRange(db, from, to),
    }),
    { skip },
  );
  const visitDates = useMemo(
    () => new Set((data?.visits ?? []).map((visit) => visit.date)),
    [data],
  );
  const routineDates = useMemo(
    () => new Set((data?.routines ?? []).map((routine) => routine.date)),
    [data],
  );
  return {
    entries: (data?.entries ??
      []) as JournalScreen_CalendarStripQuery['calendarStrip'],
    visitDates,
    routineDates,
    // False while loading and after an error: the strip then shows no dots at all.
    loaded: data !== undefined && !error,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
