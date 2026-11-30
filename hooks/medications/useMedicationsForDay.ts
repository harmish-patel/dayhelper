import { useQuery } from '@apollo/client/react';

import { MEDICATIONS_SCREEN_QUERY } from '../../screens/MedicationsScreen.queries';

// The medications and their doses for one day ("YYYY-MM-DD"). `skip` holds the query back until
// the session is ready.
export function useMedicationsForDay(date: string, skip: boolean) {
  const { data, loading, error, refetch } = useQuery(MEDICATIONS_SCREEN_QUERY, {
    variables: { date },
    skip,
  });
  return {
    medications: data?.medicationsForDate ?? [],
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
