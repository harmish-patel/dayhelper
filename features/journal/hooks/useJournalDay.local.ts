import type { JournalScreen_DayViewQuery } from '../../../gql/graphql';
import { summarizeVisits } from '../../../localdb/appointments';
import { getJournalDayView } from '../../../localdb/dayView';
import { useLiveQuery } from '../../../localdb/live';

// The composed view of one day: its journal entry, medications with doses, appointments and care
// tasks, in one read of the phone's database (one transaction: the day is topped up on open and
// the four parts agree), with the connected hook's return shape. The Appointments card's "<logged>
// /<scheduled> logged" is counted from the same visits the cards show. The read writes the day's
// rows but declares no table change, so it never re-runs itself; any real write to a table the
// day reads does re-run it. `skip` holds the read back, as in Apollo.
export function useJournalDay(date: string, skip: boolean) {
  const { data, loading, error, refetch } = useLiveQuery(
    ['journalDay', date],
    [
      'medications',
      'medication_schedule_times',
      'medication_doses',
      'medication_day_notes',
      'appointments',
      'appointment_occurrences',
      'care_routines',
      'care_routine_occurrences',
      'journal_entries',
    ],
    (db) => getJournalDayView(db, date),
    { skip },
  );
  return {
    day: data as JournalScreen_DayViewQuery['dayView'] | undefined,
    appointmentSummary: (data &&
      summarizeVisits(data.date, data.appointments)) as
      JournalScreen_DayViewQuery['appointmentSummary'] | undefined,
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
  };
}
