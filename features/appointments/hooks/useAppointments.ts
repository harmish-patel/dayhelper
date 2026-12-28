import { useState } from 'react';

import {
  APPOINTMENT_TABLES,
  getPastAppointmentOccurrences,
  getUpcomingAppointments,
  getVisitsNeedingOutcomeCount,
} from '../../../localdb/appointments';
import { useLiveQuery } from '../../../localdb/live';
import { useToday } from '../../../localdb/useToday';

// What the Appointments tab shows: the upcoming visits (one per appointment, soonest first), the
// past visits (newest first) and the number of past visits with nothing logged, read from the
// phone's database. The three reads run one after the other
// in one call on the one connection, so the lists and the count cannot disagree. `today` is the
// phone's local date and follows midnight by itself, so a screen left open reads the new day.
// `skip` holds the reads back.
export function useAppointments(skip: boolean) {
  const today = useToday();
  const { data, loading, error, refetch } = useLiveQuery(
    ['appointments', today],
    APPOINTMENT_TABLES,
    async (db) => ({
      upcoming: await getUpcomingAppointments(db),
      past: await getPastAppointmentOccurrences(db),
      needsOutcomeCount: await getVisitsNeedingOutcomeCount(db),
    }),
    { skip },
  );

  // Keep the last lists on screen while a new day loads: a loading view would close an open sheet.
  const [last, setLast] = useState(data);
  if (data && data !== last) setLast(data);
  const shown = data ?? last;

  return {
    today,
    upcoming: shown?.upcoming ?? [],
    past: shown?.past ?? [],
    needsOutcomeCount: shown?.needsOutcomeCount ?? 0,
    loading: loading && !shown,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
