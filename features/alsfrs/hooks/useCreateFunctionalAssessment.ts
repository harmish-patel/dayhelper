import { useCallback, useState } from 'react';

import {
  ASSESSMENT_TABLES,
  createFunctionalAssessment,
} from '../../../localdb/alsfrs';
import { useLocalDb } from '../../../localdb/LocalDbProvider';
import { isDuplicate } from './dataErrors';
import {
  toAssessmentInput,
  type NewAssessment,
  type SaveAssessmentResult,
} from './assessmentInput';

export type { NewAssessment };
export type CreateAssessmentResult = SaveAssessmentResult;

// Saves one post-visit entry on the phone. The input goes through the shared normalizer first;
// once saved, every screen reading the entries has been read again. 'duplicate': an entry for that
// day exists. 'failed': anything else (a refused value included).
export function useCreateFunctionalAssessment() {
  const { store } = useLocalDb();
  const [saving, setSaving] = useState(false);

  const create = useCallback(
    async (entry: NewAssessment): Promise<CreateAssessmentResult> => {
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
          createFunctionalAssessment(db, input),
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

  return { create, saving };
}
