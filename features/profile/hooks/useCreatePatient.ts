import { useCallback, useState } from 'react';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { toLocalDataError } from '../../../localdb/errors';
import { photoFiles } from '../../../localdb/expoFiles';
import { createPatientProfile, PATIENT_TABLES } from '../../../localdb/profile';
import { reportError } from '../../../shared/utils/reportError';
import type { CarePartnerRelation } from '../../../shared/types';
import { toPatientProfileInput } from './patientProfileInput';

// What the first-launch setup holds. "For myself" or "With or for someone" is not here: it only
// decides whether the care partner boxes show (they are '' when it is "For myself").
export type CreatePatientForm = {
  name: string;
  dateOfBirth: string | null;
  diagnosisYear: string | null;
  diagnosisMonth: string | null;
  underEvaluation: boolean;
  carePartnerName: string;
  carePartnerRelation: CarePartnerRelation;
  // The picked photo (the picker's resized JPEG in the cache), stored with the profile row.
  photoUri?: string | null;
};

// 'invalid': a rule refused the input, `message` is the rule's own words. 'failed': anything else.
export type CreatePatientResult =
  | 'created'
  | { error: 'invalid'; message: string }
  | { error: 'failed'; message: string };

const FAILED = 'Could not create your profile. Try again.';

// Writes the care profile, and only that. The patient gate re-runs before this resolves, so the
// start screen shows. The rules are shared's (see createPatientProfile).
export function useCreatePatient() {
  const { store } = useLocalDb();
  const [saving, setSaving] = useState(false);

  const create = useCallback(
    async (form: CreatePatientForm): Promise<CreatePatientResult> => {
      if (!store) return { error: 'failed', message: FAILED };
      setSaving(true);
      try {
        const input = toPatientProfileInput({
          ...form,
          physicianName: '',
          careCenterName: '',
          physicianPhone: '',
        });
        await store.write(PATIENT_TABLES, (db) =>
          createPatientProfile(db, photoFiles, input, form.photoUri),
        );
        return 'created';
      } catch (error) {
        const refused = toLocalDataError(error);
        if (refused.code === 'BAD_USER_INPUT') {
          return { error: 'invalid', message: refused.message };
        }
        reportError(refused, 'create the care profile');
        return { error: 'failed', message: FAILED };
      } finally {
        setSaving(false);
      }
    },
    [store],
  );

  return { create, saving };
}
