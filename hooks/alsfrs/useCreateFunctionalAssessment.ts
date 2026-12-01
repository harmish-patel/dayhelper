import { useCallback } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH,
  normalizeFunctionalAssessmentInput,
} from '@alsli-lite/shared/dist/alsfrs/assessment';

import { CREATE_FUNCTIONAL_ASSESSMENT_MUTATION } from './alsfrsOperations';

export type NewAssessment = {
  assessmentDate: string;
  bulbar: number;
  fineMotor: number;
  grossMotor: number;
  respiratory: number;
  visitLabel: string;
  appointmentId: string | null;
  appointmentDate: string | null;
  notes: string;
};

// 'duplicate': an entry for that day exists. 'failed': anything else, a lost network included.
export type CreateAssessmentResult = 'saved' | 'duplicate' | 'failed';

function isDuplicate(error: unknown): boolean {
  return (
    CombinedGraphQLErrors.is(error) &&
    error.errors.some(
      (e) =>
        (e.extensions as { code?: string } | undefined)?.code ===
        'DUPLICATE_ASSESSMENT',
    )
  );
}

// Saves one post-visit entry. The input goes through the shared normalizer first (the server runs
// the same one), so an unsendable entry never leaves the phone. Once saved, the screens on view
// (card, chart, "Function by Domain") are read again; a failed refresh does not undo the save.
export function useCreateFunctionalAssessment() {
  const client = useApolloClient();
  const [mutate, { loading: saving }] = useMutation(
    CREATE_FUNCTIONAL_ASSESSMENT_MUTATION,
  );

  const create = useCallback(
    async (entry: NewAssessment): Promise<CreateAssessmentResult> => {
      let input;
      try {
        // A label over the cap could never be saved, so it is cut to fit.
        input = normalizeFunctionalAssessmentInput({
          ...entry,
          visitLabel: entry.visitLabel
            .trim()
            .slice(0, FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH),
        });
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
