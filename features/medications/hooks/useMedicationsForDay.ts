import { useLiveQuery } from '../../../localdb/live';
import {
  MEDICATION_TABLES,
  getMedicationsForDate,
} from '../../../localdb/medications';

// How many doses of one day ("YYYY-MM-DD") are logged: `total` is the number of dose rows the day
// has, `counts` is undefined until they have loaded (or if they failed). The read tops the day up
// first, as the connected app's service does.
export function useMedicationsForDay(date: string, skip: boolean) {
  const { data, error, refetch } = useLiveQuery(
    ['medicationsForDate', date],
    MEDICATION_TABLES,
    (db) => getMedicationsForDate(db, date),
    { skip },
  );
  const doses = data?.flatMap((m) => m.doses);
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
