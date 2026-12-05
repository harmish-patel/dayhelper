import { useCallback, useState } from 'react';

import { deleteFunctionalAssessment } from '../../../localdb/alsfrs';
import { useLocalDb } from '../../../localdb/LocalDbProvider';

// Removes one entry. 'failed' covers an entry already gone and the refusal to remove the last
// one. Once removed, every screen reading the entries has been read again.
export function useDeleteFunctionalAssessment() {
  const { store } = useLocalDb();
  const [removing, setRemoving] = useState(false);

  const remove = useCallback(
    async (id: string): Promise<'removed' | 'failed'> => {
      if (!store) return 'failed';
      setRemoving(true);
      try {
        const done = await store.write(['functional_assessments'], (db) =>
          deleteFunctionalAssessment(db, id),
        );
        return done ? 'removed' : 'failed';
      } catch {
        return 'failed';
      } finally {
        setRemoving(false);
      }
    },
    [store],
  );

  return { remove, removing };
}
