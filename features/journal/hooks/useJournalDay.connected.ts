import { useQuery } from '@apollo/client/react';

import { GET_DAY_VIEW } from './journalQueries';

// The composed view of one day: its journal entry, medications with doses, and appointments.
export function useJournalDay(date: string, skip: boolean) {
  const { data, loading, error, refetch } = useQuery(GET_DAY_VIEW, {
    variables: { date },
    skip,
  });
  return {
    day: data?.dayView,
    // How many of the day's visits are logged, counted by the server: the Appointments card's
    // "<logged>/<scheduled> logged".
    appointmentSummary: data?.appointmentSummary,
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
