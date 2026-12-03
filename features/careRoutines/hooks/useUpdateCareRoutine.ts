import { useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';

import type { CareRoutineInput } from '../../../gql/graphql';
import { isNotFoundError } from '../../../shared/utils/apolloErrors';
import { UPDATE_CARE_ROUTINE_MUTATION } from './careRoutineOperations';

// Saves the edit sheet: the full snapshot of routine `id`. `today` is the phone's local date,
// fixed by the caller. The server changes sessions from today on (a new title shows on every
// day), so every cached Journal day is dropped and the Tasks tab's list is read again before the
// promise resolves. Throws only if the save fails; a routine that is already gone (NOT_FOUND)
// counts as done, and once the server has saved, a failed read does not turn it into an error.
// A second call while one is running shares its result and sends nothing.
export function useUpdateCareRoutine(today: string) {
  const client = useApolloClient();
  const [update] = useMutation(UPDATE_CARE_ROUTINE_MUTATION);
  const inFlight = useRef<Promise<void> | null>(null);
  const [saving, setSaving] = useState(false);

  function updateCareRoutine(
    id: string,
    input: CareRoutineInput,
  ): Promise<void> {
    if (inFlight.current) return inFlight.current;
    setSaving(true);
    const running = save(id, input).finally(() => {
      inFlight.current = null;
      setSaving(false);
    });
    inFlight.current = running;
    return running;
  }

  const dropJournalDays = (cache: {
    evict: (o: { fieldName: string }) => unknown;
  }) => {
    cache.evict({ fieldName: 'journalDayView' });
    cache.evict({ fieldName: 'careRoutinesForDate' });
  };

  async function save(id: string, input: CareRoutineInput) {
    try {
      await update({
        variables: { id, today, input },
        update: dropJournalDays,
      });
    } catch (err) {
      if (!isNotFoundError(err)) throw err;
      dropJournalDays(client.cache);
    }
    try {
      await client.refetchQueries({ include: ['CareRoutines'] });
    } catch (err) {
      console.error(err);
    }
  }

  return { updateCareRoutine, saving };
}
