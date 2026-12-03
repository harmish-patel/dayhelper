import { useEffect, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';

import type { CareRoutineInput } from '../../../gql/graphql';
import { isNotFoundError } from '../../../shared/utils/apolloErrors';
import { PREVIEW_CARE_ROUTINE_CHANGE_QUERY } from './careRoutineOperations';

const DEBOUNCE_MS = 250;

// What saving `input` as a new routine would change, asked of the server's planner (a dry run
// that writes nothing), so the sheet can say it before the save. `input` null (the form cannot be
// sent yet) asks nothing. A change of `input` is asked about once typing pauses. Supplies `today`
// from the phone's local date. `error` is set when the request failed; always asked of the
// server, never answered from the cache, so a lost connection shows. `preview` is only ever the
// answer for the current `input`; `pending` is true while that answer is awaited. `skip` holds
// everything back (the sheet is closed). With `id` the dry run is of editing that routine; if the
// service says it is gone (NOT_FOUND) the Tasks list is read again and `gone` is true, so the
// caller can close the sheet.
export function usePreviewCareRoutineChange(
  input: CareRoutineInput | null,
  today: string,
  skip = false,
  id?: string,
) {
  const client = useApolloClient();
  const key = input ? JSON.stringify(input) : null;
  const [settled, setSettled] = useState(input);
  useEffect(() => {
    const timer = setTimeout(
      () => setSettled(key ? (JSON.parse(key) as CareRoutineInput) : null),
      DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [key]);

  const { data, error, loading } = useQuery(PREVIEW_CARE_ROUTINE_CHANGE_QUERY, {
    variables: {
      today,
      id: id ?? null,
      input: settled as CareRoutineInput,
    },
    skip: !settled || skip,
    fetchPolicy: 'network-only',
  });
  const current = settled !== null && JSON.stringify(settled) === key;
  const active = current && !skip;
  const gone = active && id !== undefined && isNotFoundError(error);
  useEffect(() => {
    if (!gone) return;
    client.refetchQueries({ include: ['CareRoutines'] }).catch(console.error);
  }, [gone, client]);
  return {
    preview: active ? data?.previewCareRoutineChange : undefined,
    error: active ? error : undefined,
    gone,
    pending: key !== null && !skip && !error && (!current || loading),
  };
}
