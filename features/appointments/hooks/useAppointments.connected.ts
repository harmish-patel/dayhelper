import { useQuery } from '@apollo/client/react';

import { toISODateString } from '../../../shared/utils/date';
import {
  PAST_APPOINTMENTS_QUERY,
  UPCOMING_APPOINTMENTS_QUERY,
  VISITS_NEEDING_OUTCOME_COUNT_QUERY,
} from './appointmentQueries';

// What the Appointments tab shows: the upcoming visits (one per appointment, soonest first), the
// past visits (newest first) and the number of past visits with nothing logged, all in the order
// and with the "needs outcome" flags the server gives. The three reads are issued together, so
// one failure fails the whole screen. `today` is the phone's local date on every render, so a
// screen left open past midnight asks for the new day. `skip` holds the reads back until the
// session is ready.
export function useAppointments(skip: boolean) {
  const today = toISODateString(new Date());
  const options = { variables: { today }, skip };
  const upcomingQuery = useQuery(UPCOMING_APPOINTMENTS_QUERY, options);
  const pastQuery = useQuery(PAST_APPOINTMENTS_QUERY, options);
  const countQuery = useQuery(VISITS_NEEDING_OUTCOME_COUNT_QUERY, options);

  // When the day changes, `today` changes and so do the queries: keep showing the last lists
  // while the new ones load, so the screen (and a sheet with typed text) is not replaced by a
  // spinner.
  const upcoming = upcomingQuery.data ?? upcomingQuery.previousData;
  const past = pastQuery.data ?? pastQuery.previousData;
  const count = countQuery.data ?? countQuery.previousData;
  const ready = Boolean(upcoming && past && count);

  return {
    today,
    upcoming: upcoming?.upcomingAppointments ?? [],
    past: past?.pastAppointmentOccurrences ?? [],
    needsOutcomeCount: count?.visitsNeedingOutcomeCount ?? 0,
    loading:
      (upcomingQuery.loading || pastQuery.loading || countQuery.loading) &&
      !ready,
    error: upcomingQuery.error ?? pastQuery.error ?? countQuery.error,
    refetch: async () => {
      await Promise.all([
        upcomingQuery.refetch(),
        pastQuery.refetch(),
        countQuery.refetch(),
      ]);
    },
  };
}
