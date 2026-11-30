import { useQuery } from '@apollo/client/react';

import { GET_APPOINTMENTS_QUERY } from '../../screens/AppointmentsScreen.queries';

// The patient's appointments. `skip` holds the query back until the session is ready.
export function useAppointments(skip: boolean) {
  const { data, loading, error, refetch } = useQuery(GET_APPOINTMENTS_QUERY, {
    skip,
  });
  return {
    appointments: data?.appointments ?? [],
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
