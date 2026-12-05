import { useCallback, useState } from 'react';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { photoFiles } from '../../../localdb/expoFiles';
import { PATIENT_TABLES, savePatientProfile } from '../../../localdb/profile';
import { reportError } from '../../../shared/utils/reportError';
import {
  toPatientProfileInput,
  type PatientProfileForm,
} from './patientProfileInput';

export type SaveProfileResult = 'saved' | 'failed';

// Saves the whole profile (and its photo change) from the edit sheet, in one call to the data
// layer, which owns the write order and the one commit. Any failure is 'failed'; the sheet has
// already shown a rule's own message before it gets here.
export function useSavePatientProfile() {
  const { store } = useLocalDb();
  const [saving, setSaving] = useState(false);

  const save = useCallback(
    async (form: PatientProfileForm): Promise<SaveProfileResult> => {
      if (!store) return 'failed';
      setSaving(true);
      try {
        const input = toPatientProfileInput(form);
        await store.write(PATIENT_TABLES, (db) =>
          savePatientProfile(db, photoFiles, input, form.photo),
        );
        return 'saved';
      } catch (error) {
        reportError(error, 'save the care profile');
        return 'failed';
      } finally {
        setSaving(false);
      }
    },
    [store],
  );

  return { save, saving };
}
