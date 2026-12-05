import { useRef } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import type { MedicationInput } from '../../../gql/graphql';
import { toISODateString } from '../../../shared/utils/date';
import { CREATE_MEDICATION_MUTATION } from './addMedication';
import {
  MEDICATIONS_LIST_QUERY,
  MEDICATION_DOSES_FOR_DAY_QUERY,
} from './medicationQueries';

// Adds a prescription starting on `input.startDate` (today, later, or in the past: the server
// plans its doses). Supplies `today` from the phone's local date. The medications list and the
// open day's doses are read again before the promise resolves, so the caller can close the sheet
// and find the change. Throws only if the save fails: once the server has saved, a failed read
// does not turn the save into an error (a retry would add a duplicate). A second call while one
// is running shares its result and sends nothing.
export function useCreateMedication() {
  const client = useApolloClient();
  const [create, { loading }] = useMutation(CREATE_MEDICATION_MUTATION);
  const inFlight = useRef<Promise<void> | null>(null);

  function createMedication(input: MedicationInput): Promise<void> {
    if (inFlight.current) return inFlight.current;
    const running = save(input).finally(() => {
      inFlight.current = null;
    });
    inFlight.current = running;
    return running;
  }

  async function save(input: MedicationInput) {
    await create({
      variables: { today: toISODateString(new Date()), input },
      update: (cache) => {
        // Days of the Journal and of the doses visited earlier are not in an active query, so the
        // cache drops them and each is read again when opened.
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

  return { createMedication, saving: loading };
}
