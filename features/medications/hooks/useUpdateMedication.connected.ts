import { useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import type { MedicationInput } from '../../../gql/graphql';
import { toISODateString } from '../../../shared/utils/date';
import { UPDATE_MEDICATION_MUTATION } from './addMedication';
import {
  MEDICATIONS_LIST_QUERY,
  MEDICATION_DOSES_FOR_DAY_QUERY,
} from './medicationQueries';

// Saves the edit sheet: the full snapshot of medication `id`. Supplies `today` from the phone's
// local date. The server changes dose rows from today on (and renames show on every day), so every
// cached Journal day and dose read is dropped, and the list and the open day's doses are read
// again before the promise resolves. Throws only if the save fails; once the server has saved, a
// failed read does not turn it into an error. A second call while one is running shares its
// result and sends nothing.
export function useUpdateMedication() {
  const client = useApolloClient();
  const [update] = useMutation(UPDATE_MEDICATION_MUTATION);
  const inFlight = useRef<Promise<void> | null>(null);
  const [saving, setSaving] = useState(false);

  function updateMedication(id: string, input: MedicationInput): Promise<void> {
    if (inFlight.current) return inFlight.current;
    setSaving(true);
    const running = save(id, input).finally(() => {
      inFlight.current = null;
      setSaving(false);
    });
    inFlight.current = running;
    return running;
  }

  async function save(id: string, input: MedicationInput) {
    await update({
      variables: { id, today: toISODateString(new Date()), input },
      update: (cache) => {
        cache.evict({ fieldName: 'journalDayView' });
        cache.evict({ fieldName: 'medicationsForDate' });
      },
    });
    try {
      await client.refetchQueries({
        include: [MEDICATIONS_LIST_QUERY, MEDICATION_DOSES_FOR_DAY_QUERY],
      });
    } catch (err) {
      console.error(err);
    }
  }

  return { updateMedication, saving };
}
