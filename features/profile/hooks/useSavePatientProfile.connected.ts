import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';

import { UPDATE_PATIENT_PROFILE_MUTATION } from './profileQueries';
import {
  toPatientProfileInput,
  type PatientProfileForm,
} from './patientProfileInput';

// `{ message }`: the data layer refused the profile with a rule's own message (local app only).
export type SaveProfileResult = 'saved' | 'failed' | { message: string };

// Saves the whole profile from the edit sheet. Any failure, a lost network included, is 'failed'.
// On success the reply updates the cached patient, so the card shows the new values.
export function useSavePatientProfile() {
  const [mutate, { loading: saving }] = useMutation(
    UPDATE_PATIENT_PROFILE_MUTATION,
  );

  const save = useCallback(
    async (form: PatientProfileForm): Promise<SaveProfileResult> => {
      try {
        await mutate({ variables: { input: toPatientProfileInput(form) } });
        return 'saved';
      } catch {
        return 'failed';
      }
    },
    [mutate],
  );

  return { save, saving };
}
