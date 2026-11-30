import { useQuery } from '@apollo/client/react';

import { LOAD_PROFILE_QUERY } from './profileQueries';

// The profile card, the ALSFRS-R history and the appointments the next visit comes from.
// `skip` holds the query back until the session is ready.
export function useProfile(skip: boolean) {
  const { data, loading, error, refetch } = useQuery(LOAD_PROFILE_QUERY, {
    skip,
  });
  return {
    data,
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
