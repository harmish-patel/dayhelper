import { useCallback } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import { UPDATE_FUNCTIONAL_ASSESSMENT_MUTATION } from './alsfrsOperations';
import { isDuplicate } from './dataErrors';
import {
  toAssessmentInput,
  type NewAssessment,
  type SaveAssessmentResult,
} from './assessmentInput';

// Replaces every field of one entry. Same rules as saving a new one; once saved, the screens on
// view are read again (a changed date can reorder the history).
export function useUpdateFunctionalAssessment() {
  const client = useApolloClient();
  const [mutate, { loading: saving }] = useMutation(
    UPDATE_FUNCTIONAL_ASSESSMENT_MUTATION,
  );

  const update = useCallback(
    async (id: string, entry: NewAssessment): Promise<SaveAssessmentResult> => {
      let input;
      try {
        input = toAssessmentInput(entry);
      } catch {
        return 'failed';
      }
      try {
        await mutate({ variables: { id, input } });
      } catch (error) {
        return isDuplicate(error) ? 'duplicate' : 'failed';
      }
      try {
        await client.refetchQueries({ include: 'active' });
      } catch {
        // ignored on purpose
      }
      return 'saved';
    },
    [client, mutate],
  );

  return { update, saving };
}
