import { useQuery } from '@apollo/client/react';

import { toISODateString } from '../../utils/date';
import { UPCOMING_APPOINTMENTS_QUERY } from './appointmentQueries';

// The patient's upcoming visits, one per appointment, soonest first, in the order the server
// gives. Supplies `today` from the phone's local date on every render, so a screen left open
// past midnight asks for the new day. `skip` holds the query back until the session is ready.
export function useUpcomingAppointments(skip: boolean) {
  const { data, previousData, loading, error, refetch } = useQuery(
    UPCOMING_APPOINTMENTS_QUERY,
    { variables: { today: toISODateString(new Date()) }, skip },
  );
  // When the day changes, `today` changes and so does the query: keep showing the last list while
  // the new one loads, so the screen (and a sheet with typed text) is not replaced by a spinner.
  const shown = data ?? previousData;
  return {
    appointments: shown?.upcomingAppointments ?? [],
    loading: loading && !shown,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
