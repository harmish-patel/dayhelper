import { useQuery } from '@apollo/client/react';

import { MEDICATIONS_LIST_QUERY } from './medicationQueries';

// The prescriptions active on `today`, in the order the service returns them (started earliest
// first). `skip` holds the query back until the session is ready.
export function useMedications(today: string, skip: boolean) {
  const { data, loading, error, refetch } = useQuery(MEDICATIONS_LIST_QUERY, {
    variables: { activeOn: today },
    skip,
  });
  return {
    medications: data?.medications ?? [],
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
