import { useCallback } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import { DELETE_FUNCTIONAL_ASSESSMENT_MUTATION } from './alsfrsOperations';

// Removes one entry. 'failed' covers a lost network, an entry already gone and the server
// refusing to remove the last one. Once removed, the screens on view are read again.
export function useDeleteFunctionalAssessment() {
  const client = useApolloClient();
  const [mutate, { loading: removing }] = useMutation(
    DELETE_FUNCTIONAL_ASSESSMENT_MUTATION,
  );

  const remove = useCallback(
    async (id: string): Promise<'removed' | 'failed'> => {
      try {
        const { data } = await mutate({ variables: { id } });
        if (!data?.deleteFunctionalAssessment) return 'failed';
      } catch {
        return 'failed';
      }
      try {
        await client.refetchQueries({ include: 'active' });
      } catch {
        // ignored on purpose
      }
      return 'removed';
    },
    [client, mutate],
  );

  return { remove, removing };
}
