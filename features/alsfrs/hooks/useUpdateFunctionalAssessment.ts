import { useCallback, useState } from 'react';

import {
  ASSESSMENT_TABLES,
  updateFunctionalAssessment,
} from '../../../localdb/alsfrs';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { isDuplicate } from './dataErrors';
import {
  toAssessmentInput,
  type NewAssessment,
  type SaveAssessmentResult,
} from './assessmentInput';

// Replaces every field of one entry (its creation time is kept). Same rules as saving a new one.
export function useUpdateFunctionalAssessment() {
  const { store } = useLocalDb();
  const [saving, setSaving] = useState(false);

  const update = useCallback(
    async (id: string, entry: NewAssessment): Promise<SaveAssessmentResult> => {
      if (!store) return 'failed';
      let input;
      try {
        input = toAssessmentInput(entry);
      } catch {
        return 'failed';
      }
      setSaving(true);
      try {
        await store.write(ASSESSMENT_TABLES, (db) =>
          updateFunctionalAssessment(db, id, input),
        );
        return 'saved';
      } catch (error) {
        return isDuplicate(error) ? 'duplicate' : 'failed';
      } finally {
        setSaving(false);
      }
    },
    [store],
  );

  return { update, saving };
}
