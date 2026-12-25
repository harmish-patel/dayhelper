import { useCallback, useState } from 'react';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { toLocalDataError } from '../../../localdb/errors';
import { photoFiles } from '../../../localdb/expoFiles';
import { createPatientProfile, PATIENT_TABLES } from '../../../localdb/profile';
import { reportError } from '../../../shared/utils/reportError';
import { toPatientProfileInput } from './patientProfileInput';

// What the first-launch setup holds.
export type CreatePatientForm = {
  name: string;
  dateOfBirth: string | null;
  // The picked photo (the picker's resized JPEG in the cache), stored with the profile row.
  photoUri?: string | null;
};

// 'invalid': a rule refused the input, `message` is the rule's own words. 'failed': anything else.
export type CreatePatientResult =
  | 'created'
  | { error: 'invalid'; message: string }
  | { error: 'failed'; message: string };

const FAILED = 'Could not create your profile. Try again.';

// Writes the profile, and only that. The patient gate re-runs before this resolves, so the
// start screen shows. The rules are shared's (see createPatientProfile).
export function useCreatePatient() {
  const { store } = useLocalDb();
  const [saving, setSaving] = useState(false);

  const create = useCallback(
    async (form: CreatePatientForm): Promise<CreatePatientResult> => {
      if (!store) return { error: 'failed', message: FAILED };
      setSaving(true);
      try {
        const input = toPatientProfileInput(form);
        await store.write(PATIENT_TABLES, (db) =>
          createPatientProfile(db, photoFiles, input, form.photoUri),
        );
        return 'created';
      } catch (error) {
        const refused = toLocalDataError(error);
        if (refused.code === 'BAD_USER_INPUT') {
          return { error: 'invalid', message: refused.message };
        }
        reportError(refused, 'create the profile');
        return { error: 'failed', message: FAILED };
      } finally {
        setSaving(false);
      }
    },
    [store],
  );

  return { create, saving };
}
