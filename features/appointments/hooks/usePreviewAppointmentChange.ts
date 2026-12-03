import { useEffect, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';

import type { AppointmentInput } from '../../../gql/graphql';
import { isNotFoundError } from '../../../shared/utils/apolloErrors';
import { PREVIEW_APPOINTMENT_CHANGE_QUERY } from './appointmentOperations';

const DEBOUNCE_MS = 250;

// What saving `input` would change, asked of the server's planner (a dry run that writes nothing),
// so the sheet can say it before the save. `input` null (the form cannot be sent yet) asks
// nothing. A change of `input` is asked about once typing pauses. `today` is the phone's local
// date, fixed by the caller. `error` is set when the request failed; always asked of the server,
// never answered from the cache, so a lost connection shows. `preview` is only ever the answer
// for the current `input`; `pending` is true while that answer is awaited. `skip` holds
// everything back (the sheet is closed, or nothing differs from what is stored). With `id` the
// dry run is of editing that appointment; if the service says it is gone (NOT_FOUND) the lists
// are read again and `gone` is true, so the caller can close the sheet.
export function usePreviewAppointmentChange(
  input: AppointmentInput | null,
  today: string,
  skip = false,
  id?: string,
) {
  const client = useApolloClient();
  const key = input ? JSON.stringify(input) : null;
  const [settled, setSettled] = useState(input);
  useEffect(() => {
    const timer = setTimeout(
      () => setSettled(key ? (JSON.parse(key) as AppointmentInput) : null),
      DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [key]);

  const { data, error, loading } = useQuery(PREVIEW_APPOINTMENT_CHANGE_QUERY, {
    variables: {
      today,
      id: id ?? null,
      input: settled as AppointmentInput,
    },
    skip: !settled || skip,
    fetchPolicy: 'network-only',
  });
  const current = settled !== null && JSON.stringify(settled) === key;
  const active = current && !skip;
  const gone = active && id !== undefined && isNotFoundError(error);
  useEffect(() => {
    if (!gone) return;
    client.refetchQueries({ include: 'active' }).catch(console.error);
  }, [gone, client]);
  return {
    preview: active ? data?.previewAppointmentChange : undefined,
    error: active ? error : undefined,
    gone,
    pending: key !== null && !skip && !error && (!current || loading),
  };
}
