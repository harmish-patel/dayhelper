import { useMutation } from '@apollo/client/react';

import type { CreateAppointmentInput } from '../../gql/graphql';
import {
  CREATE_APPOINTMENT_MUTATION,
  UPDATE_APPOINTMENT_MUTATION,
} from './appointmentOperations';

// Creates an appointment, or updates one when `id` is given. The list is refetched before the
// promise resolves, so the caller can close the form and find the change in the list. Throws if
// the save fails.
export function useSaveAppointment() {
  const [create, { loading: creating }] = useMutation(
    CREATE_APPOINTMENT_MUTATION,
  );
  const [update, { loading: updating }] = useMutation(
    UPDATE_APPOINTMENT_MUTATION,
  );

  async function save(input: CreateAppointmentInput, id?: string) {
    const refetch = {
      refetchQueries: ['GetAppointments'],
      awaitRefetchQueries: true,
    };
    if (id) {
      await update({ variables: { id, input }, ...refetch });
    } else {
      await create({ variables: { input }, ...refetch });
    }
  }

  return { save, saving: creating || updating };
}
