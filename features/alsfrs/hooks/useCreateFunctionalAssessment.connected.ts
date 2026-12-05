import { useCallback } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import { CREATE_FUNCTIONAL_ASSESSMENT_MUTATION } from './alsfrsOperations';
import { isDuplicate } from './dataErrors';
import {
  toAssessmentInput,
  type NewAssessment,
  type SaveAssessmentResult,
} from './assessmentInput';

export type { NewAssessment };
export type CreateAssessmentResult = SaveAssessmentResult;

// Saves one post-visit entry. The input goes through the shared normalizer first, so an
// unsendable entry never leaves the phone. Once saved, the screens on view (card, chart,
// "Function by Domain") are read again; a failed refresh does not undo the save.
export function useCreateFunctionalAssessment() {
  const client = useApolloClient();
  const [mutate, { loading: saving }] = useMutation(
    CREATE_FUNCTIONAL_ASSESSMENT_MUTATION,
  );

  const create = useCallback(
    async (entry: NewAssessment): Promise<CreateAssessmentResult> => {
      let input;
      try {
        input = toAssessmentInput(entry);
      } catch {
        return 'failed';
      }
      try {
        await mutate({ variables: { input } });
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

  return { create, saving };
}
