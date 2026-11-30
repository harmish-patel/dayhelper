import { useMutation } from '@apollo/client/react';

import type { Modality } from '../../gql/graphql';
import { toISODateString, toTimeOfDay } from '../../utils/date';
import {
  CREATE_APPOINTMENT_MUTATION,
  UPDATE_APPOINTMENT_MUTATION,
} from './appointmentOperations';

// What the form holds. `scheduledAt` is the picker's value in the phone's zone: its date and its
// time of day are sent apart, so the visit keeps its local time.
export type AppointmentForm = {
  title: string;
  providerName: string;
  modality: Modality;
  scheduledAt: Date;
  location: string;
  notes: string;
};

// Creates a one-off appointment, or updates one when `id` (the appointment's id, not a visit's)
// is given. Only one-offs are saved from the app until the Repeat field exists (G30), so the
// input always says `repeat: null` and anchors the visit on the form's date. The visits' lists
// (and every other query on screen) are refetched before the promise resolves, so the caller can close the form and find the
// change in the list. Throws if the save fails.
export function useSaveAppointment() {
  const [create, { loading: creating }] = useMutation(
    CREATE_APPOINTMENT_MUTATION,
  );
  const [update, { loading: updating }] = useMutation(
    UPDATE_APPOINTMENT_MUTATION,
  );

  async function save(form: AppointmentForm, id?: string) {
    const input = {
      title: form.title,
      providerName: form.providerName,
      modality: form.modality,
      scheduleFrom: toISODateString(form.scheduledAt),
      timeOfDay: toTimeOfDay(form.scheduledAt),
      location: form.location,
      notes: form.notes || null,
      repeat: null,
    };
    const today = toISODateString(new Date());
    const options = {
      // Days of the Journal that were visited earlier are not in an active query, so the cache
      // drops them and each is read again when opened.
      update: (cache: { evict: (o: { fieldName: string }) => unknown }) => {
        cache.evict({ fieldName: 'journalDayView' });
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
