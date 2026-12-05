import { useQuery } from '@apollo/client/react';

import { MEDICATION_DOSES_FOR_DAY_QUERY } from './medicationQueries';

// How many doses of one day ("YYYY-MM-DD") are logged. `total` is the number of dose rows the
// server returned for the day, not the sum of the medications' schedule times: on the day of an
// edit the two can differ. `counts` is undefined until the doses have loaded (or if they failed).
export function useMedicationsForDay(date: string, skip: boolean) {
  const { data, error, refetch } = useQuery(MEDICATION_DOSES_FOR_DAY_QUERY, {
    variables: { date },
    skip,
  });
  const doses = data?.medicationsForDate.flatMap((m) => m.doses);
  return {
    counts: doses && {
      taken: doses.filter((d) => d.taken).length,
      total: doses.length,
    },
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
