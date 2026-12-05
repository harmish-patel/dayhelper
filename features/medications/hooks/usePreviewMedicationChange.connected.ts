import { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';

import type { MedicationInput } from '../../../gql/graphql';
import { toISODateString } from '../../../shared/utils/date';
import { PREVIEW_MEDICATION_CHANGE_QUERY } from './addMedication';

const DEBOUNCE_MS = 250;

// What saving `input` would change, asked of the server's planner (a dry run that writes
// nothing), so the sheet can say it before the save. `input` null (the form cannot be sent yet)
// asks nothing. A change of `input` is asked about once typing pauses. Supplies `today` from the
// phone's local date. `error` is set when the request failed; always asked of the server, never
// answered from the cache, so a lost connection shows. `preview` is only ever the answer for the
// current `input`; `pending` is true while that answer is awaited (typing, or the request).
// `skip` holds everything back (the sheet is closed). With `id` the dry run is of editing that
// medication.
export function usePreviewMedicationChange(
  input: MedicationInput | null,
  skip = false,
  id?: string,
) {
  const key = input ? JSON.stringify(input) : null;
  const [settled, setSettled] = useState(input);
  useEffect(() => {
    const timer = setTimeout(
      () => setSettled(key ? (JSON.parse(key) as MedicationInput) : null),
      DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [key]);

  const current = settled !== null && JSON.stringify(settled) === key;
  // Only the settled input that is also the current one is asked: a stale one (typing, or the
  // sheet just stopped skipping) would be answered for something the form no longer holds.
  const { data, error, loading } = useQuery(PREVIEW_MEDICATION_CHANGE_QUERY, {
    variables: {
      today: toISODateString(new Date()),
      id: id ?? null,
      input: settled as MedicationInput,
    },
    skip: !current || skip,
    fetchPolicy: 'network-only',
  });
  const active = current && !skip;
  return {
    preview: active ? data?.previewMedicationChange : undefined,
    error: active ? error : undefined,
    pending: key !== null && !skip && !error && (!current || loading),
  };
}
