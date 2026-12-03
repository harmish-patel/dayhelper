import { useMutation } from '@apollo/client/react';
import type { AppointmentInput } from '../../../gql/graphql';
import {
  CREATE_APPOINTMENT_MUTATION,
  UPDATE_APPOINTMENT_MUTATION,
} from './appointmentOperations';

// Creates an appointment (a one-off or a series), or updates one when `id` (the appointment's id,
// not a visit's) is given. `input` is the whole appointment as the sheet built it; `today` is the
// phone's local date, fixed by the caller. The visits' lists (and every other query on screen) are
// refetched before the promise resolves, so the caller can close the sheet and find the change in
// the list. Throws if the save fails; the caller keeps the sheet open.
export function useSaveAppointment(today: string) {
  const [create, { loading: creating }] = useMutation(
    CREATE_APPOINTMENT_MUTATION,
  );
  const [update, { loading: updating }] = useMutation(
    UPDATE_APPOINTMENT_MUTATION,
  );
  async function save(input: AppointmentInput, id?: string) {
    const options = {
      // Days of the Journal that were visited earlier are not in an active query, so the cache
      // drops them and each is read again when opened.
      update: (cache: { evict: (o: { fieldName: string }) => unknown }) => {
        cache.evict({ fieldName: 'journalDayView' });
        cache.evict({ fieldName: 'appointmentsForDate' });
        cache.evict({ fieldName: 'appointmentDaySummary' });
      },
      // Every query on screen is read again (the list, Profile's NEXT VISIT, the open Journal
      // day); naming them would warn about one that was never opened, and a mistyped name fails
      // silently.
      refetchQueries: 'active' as const,
      awaitRefetchQueries: true,
    };
    if (id) {
      await update({ variables: { id, today, input }, ...options });
    } else {
      await create({ variables: { today, input }, ...options });
    }
  }
  return { save, saving: creating || updating };
}
