import { useMutation } from '@apollo/client/react';

import type { MedicationInput } from '../../gql/graphql';
import { toISODateString } from '../../utils/date';
import { CREATE_MEDICATION_MUTATION } from './addMedication';

// Adds a prescription starting on `input.startDate` (today, later, or in the past: the server
// plans its doses). Supplies `today` from the phone's local date. The queries on screen (the
// medications list, the open Journal day, the banner count) are read again before the promise
// resolves, so the caller can close the sheet and find the change. Throws if the save fails.
export function useCreateMedication() {
  const [create, { loading }] = useMutation(CREATE_MEDICATION_MUTATION);

  async function createMedication(input: MedicationInput) {
    await create({
      variables: { today: toISODateString(new Date()), input },
      update: (cache) => {
        // Days of the Journal and of the doses visited earlier are not in an active query, so the
        // cache drops them and each is read again when opened.
        cache.evict({ fieldName: 'journalDayView' });
        cache.evict({ fieldName: 'medicationsForDate' });
      },
      refetchQueries: 'active',
      awaitRefetchQueries: true,
    });
  }

  return { createMedication, saving: loading };
}
