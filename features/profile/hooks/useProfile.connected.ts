import { useQuery } from '@apollo/client/react';

import { toISODateString } from '../../../shared/utils/date';
import { LOAD_PROFILE_QUERY } from './profileQueries';

// The profile card, the ALSFRS-R history and the upcoming visits the next visit comes from (the
// first one, as the server orders them). Supplies `today` from the phone's local date on every
// render. `skip` holds the query back until the session is ready.
export function useProfile(skip: boolean) {
  const { data, loading, error, refetch } = useQuery(LOAD_PROFILE_QUERY, {
    variables: { today: toISODateString(new Date()) },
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
