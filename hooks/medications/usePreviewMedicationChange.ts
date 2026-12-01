import { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';

import type { MedicationInput } from '../../gql/graphql';
import { toISODateString } from '../../utils/date';
import { PREVIEW_MEDICATION_CHANGE_QUERY } from './addMedication';

const DEBOUNCE_MS = 250;

// What saving `input` would change, asked of the server's planner (a dry run that writes
// nothing), so the sheet can say it before the save. `input` null (the form cannot be sent yet)
// asks nothing. A change of `input` is asked about once typing pauses. Supplies `today` from the
// phone's local date. `error` is set when the request failed; always asked of the server, never
// answered from the cache, so a lost connection shows.
export function usePreviewMedicationChange(input: MedicationInput | null) {
  const key = input ? JSON.stringify(input) : null;
  const [settled, setSettled] = useState(input);
  useEffect(() => {
    const timer = setTimeout(
      () => setSettled(key ? (JSON.parse(key) as MedicationInput) : null),
      DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [key]);

  const { data, error, loading } = useQuery(PREVIEW_MEDICATION_CHANGE_QUERY, {
    variables: {
      today: toISODateString(new Date()),
      input: settled as MedicationInput,
    },
    skip: !settled,
    fetchPolicy: 'network-only',
  });
  return {
    preview: settled ? data?.previewMedicationChange : undefined,
    error: settled ? error : undefined,
    loading,
  };
}
