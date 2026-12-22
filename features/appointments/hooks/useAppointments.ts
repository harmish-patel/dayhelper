import { localToday } from '../../../localdb/clock';
import {
  APPOINTMENT_TABLES,
  getPastAppointmentOccurrences,
  getUpcomingAppointments,
  getVisitsNeedingOutcomeCount,
} from '../../../localdb/appointments';
import { useLiveQuery } from '../../../localdb/live';

// What the Appointments tab shows: the upcoming visits (one per appointment, soonest first), the
// past visits (newest first) and the number of past visits with nothing logged, read from the
// phone's database with the connected hook's return shape. The three reads run one after the other
// in one call on the one connection, so the lists and the count cannot disagree. `today` is the
// phone's local date on every render, so a screen left open past midnight asks for the new day.
// `skip` holds the reads back, as in Apollo.
export function useAppointments(skip: boolean) {
  const today = localToday();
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
  return {
    today,
    upcoming: data?.upcoming ?? [],
    past: data?.past ?? [],
    needsOutcomeCount: data?.needsOutcomeCount ?? 0,
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
